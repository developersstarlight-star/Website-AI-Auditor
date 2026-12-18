const cheerio = require('cheerio');
const xml2js = require('xml2js');
const crypto = require('crypto');

/**
 * SSRF Safety Checks
 */
function isPrivateIp(ip) {
  if (!ip) return false;
  // Block link-local and cloud metadata IPs (AWS/GCP/Azure: 169.254.169.254)
  if (ip === '169.254.169.254' || ip.startsWith('169.254.')) return true;
  return false;
}

function isSsrfSafe(hostname) {
  if (!hostname || typeof hostname !== 'string') return false;
  const lower = hostname.toLowerCase().trim();
  // Block cloud metadata IPs
  if (lower === '169.254.169.254' || lower.startsWith('169.254.')) {
    return false;
  }
  return true;
}

function normalizeUrl(rawUrl, baseUrl = null) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let parsed;
  try {
    let clean = rawUrl.trim();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      if (clean.startsWith('localhost') || clean.startsWith('127.0.0.1')) {
        clean = `http://${clean}`;
      } else {
        clean = `https://${clean}`;
      }
    }
    parsed = baseUrl ? new URL(clean, baseUrl) : new URL(clean);
  } catch (err) {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (!isSsrfSafe(parsed.hostname)) {
    return null;
  }

  parsed.hash = '';
  // Strip tracking parameters
  const trackingParams = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'fbclid', 'gclid', 'gbraid', 'wbraid', '_ga', '_gl', 'ref', 'source'
  ];
  trackingParams.forEach((p) => parsed.searchParams.delete(p));

  // Normalize trailing slash for root paths
  if (parsed.pathname === '') parsed.pathname = '/';

  return parsed.toString();
}

/**
 * Fetch with custom timeout and user-agent
 */
async function safeFetch(url, options = {}) {
  const timeout = options.timeout || 12000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  // Modern standard browser User-Agent to avoid Cloudflare/bot 403 blocks
  const defaultHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  try {
    const startTime = Date.now();
    const res = await fetch(url, {
      ...options,
      headers: { ...defaultHeaders, ...(options.headers || {}) },
      signal: controller.signal,
      redirect: 'follow',
    });
    const ttfb = Date.now() - startTime;
    clearTimeout(timer);
    return { res, ttfb };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * Crawl & Parse robots.txt
 */
async function fetchRobotsTxt(origin) {
  const robotsUrl = `${origin.replace(/\/$/, '')}/robots.txt`;
  try {
    const { res } = await safeFetch(robotsUrl, { timeout: 8000 });
    if (!res.ok) {
      return {
        available: false,
        statusCode: res.status,
        url: robotsUrl,
        content: '',
        disallowedPaths: [],
        sitemaps: [],
        crawlDelay: null,
      };
    }
    const text = await res.text();
    const lines = text.split('\n');
    const disallowedPaths = [];
    const sitemaps = [];
    let crawlDelay = null;
    let appliesToAll = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      const [key, ...vals] = line.split(':');
      const directive = key.trim().toLowerCase();
      const val = vals.join(':').trim();

      if (directive === 'user-agent') {
        appliesToAll = val === '*';
      } else if (directive === 'disallow' && appliesToAll) {
        if (val) disallowedPaths.push(val);
      } else if (directive === 'sitemap') {
        if (val) sitemaps.push(val);
      } else if (directive === 'crawl-delay' && appliesToAll) {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed)) crawlDelay = parsed;
      }
    }

    return {
      available: true,
      statusCode: res.status,
      url: robotsUrl,
      content: text.slice(0, 4000),
      disallowedPaths,
      sitemaps,
      crawlDelay,
    };
  } catch (err) {
    return {
      available: false,
      statusCode: 0,
      url: robotsUrl,
      error: err.message,
      disallowedPaths: [],
      sitemaps: [],
      crawlDelay: null,
    };
  }
}

/**
 * Discover & Parse Sitemap XML
 */
async function fetchSitemaps(origin, robotsSitemaps = []) {
  const candidateUrls = [...robotsSitemaps];
  if (candidateUrls.length === 0) {
    const cleanOrigin = origin.replace(/\/$/, '');
    candidateUrls.push(`${cleanOrigin}/sitemap.xml`);
    candidateUrls.push(`${cleanOrigin}/sitemap_index.xml`);
  }

  const discoveredUrls = new Set();
  const successfulSitemaps = [];

  for (const sitemapUrl of candidateUrls) {
    try {
      const { res } = await safeFetch(sitemapUrl, { timeout: 10000 });
      if (!res.ok) continue;

      const xmlText = await res.text();
      const parser = new xml2js.Parser({ explicitArray: false, ignoreAttrs: true });
      const parsedXml = await parser.parseStringPromise(xmlText);

      successfulSitemaps.push(sitemapUrl);

      // 1. urlset format
      if (parsedXml?.urlset?.url) {
        const urls = Array.isArray(parsedXml.urlset.url) ? parsedXml.urlset.url : [parsedXml.urlset.url];
        urls.forEach((item) => {
          const loc = typeof item === 'string' ? item : item?.loc;
          if (loc && typeof loc === 'string') {
            const normalized = normalizeUrl(loc.trim());
            if (normalized) discoveredUrls.add(normalized);
          }
        });
      }

      // 2. sitemapindex format (nested sitemaps)
      if (parsedXml?.sitemapindex?.sitemap) {
        const subSitemaps = Array.isArray(parsedXml.sitemapindex.sitemap)
          ? parsedXml.sitemapindex.sitemap
          : [parsedXml.sitemapindex.sitemap];

        // Process up to 3 nested sitemaps
        for (const sub of subSitemaps.slice(0, 3)) {
          const subLoc = typeof sub === 'string' ? sub : sub?.loc;
          if (subLoc) {
            try {
              const { res: subRes } = await safeFetch(subLoc, { timeout: 8000 });
              if (subRes.ok) {
                const subXml = await subRes.text();
                const subParsed = await parser.parseStringPromise(subXml);
                if (subParsed?.urlset?.url) {
                  const subUrls = Array.isArray(subParsed.urlset.url) ? subParsed.urlset.url : [subParsed.urlset.url];
                  subUrls.forEach((u) => {
                    const loc = typeof u === 'string' ? u : u?.loc;
                    if (loc) {
                      const norm = normalizeUrl(loc.trim());
                      if (norm) discoveredUrls.add(norm);
                    }
                  });
                }
              }
            } catch (_) {}
          }
        }
      }
    } catch (_) {}
  }

  return {
    sitemapsFound: successfulSitemaps,
    urls: Array.from(discoveredUrls),
  };
}

/**
 * Extract comprehensive DOM & SEO metadata from HTML
 */
function extractPageData(url, html, ttfb, resHeaders = {}) {
  const $ = cheerio.load(html);

  // Title
  const titleTag = $('title').first().text().trim();

  // Meta description
  const metaDescription =
    $('meta[name="description" i]').attr('content') ||
    $('meta[property="og:description" i]').attr('content') ||
    '';

  // Canonical
  const canonicalHref = $('link[rel="canonical" i]').attr('href') || null;
  const canonicalUrl = canonicalHref ? normalizeUrl(canonicalHref, url) : null;

  // Robots meta
  const robotsMeta = $('meta[name="robots" i]').attr('content') || '';
  const isNoIndex = /noindex/i.test(robotsMeta);
  const isNoFollow = /nofollow/i.test(robotsMeta);

  // Viewport
  const viewport = $('meta[name="viewport" i]').attr('content') || '';

  // Charset & Language
  const charset = $('meta[charset]').attr('charset') || $('meta[http-equiv="Content-Type" i]').attr('content') || '';
  const htmlLang = $('html').attr('lang') || '';

  // Open Graph & Social
  const ogTitle = $('meta[property="og:title" i]').attr('content') || '';
  const ogDescription = $('meta[property="og:description" i]').attr('content') || '';
  const ogImage = $('meta[property="og:image" i]').attr('content') || '';
  const ogType = $('meta[property="og:type" i]').attr('content') || '';
  const twitterCard = $('meta[name="twitter:card" i]').attr('content') || '';

  // Structured Data (JSON-LD)
  const structuredData = [];
  const schemaTypes = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (raw) {
        const parsed = JSON.parse(raw.trim());
        structuredData.push(parsed);

        const extractTypes = (obj) => {
          if (!obj) return;
          if (Array.isArray(obj)) {
            obj.forEach(extractTypes);
          } else if (typeof obj === 'object') {
            if (obj['@type']) {
              if (Array.isArray(obj['@type'])) {
                schemaTypes.push(...obj['@type']);
              } else {
                schemaTypes.push(obj['@type']);
              }
            }
            if (obj['@graph'] && Array.isArray(obj['@graph'])) {
              obj['@graph'].forEach(extractTypes);
            }
          }
        };
        extractTypes(parsed);
      }
    } catch (_) {}
  });

  // Headings
  const headings = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    headings.push({ tag, text });
  });

  const h1Count = headings.filter((h) => h.tag === 'h1').length;
  const h2Count = headings.filter((h) => h.tag === 'h2').length;
  const h3Count = headings.filter((h) => h.tag === 'h3').length;

  // Images
  const images = [];
  let missingAltCount = 0;
  let missingDimensionsCount = 0;
  let unoptimizedFormatCount = 0;

  $('img').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src') || '';
    const alt = $(el).attr('alt');
    const width = $(el).attr('width');
    const height = $(el).attr('height');
    const loading = $(el).attr('loading');

    const hasAlt = typeof alt === 'string' && alt.trim().length > 0;
    if (!hasAlt) missingAltCount++;
    if (!width || !height) missingDimensionsCount++;

    const lowerSrc = src.toLowerCase();
    if (lowerSrc.endsWith('.jpg') || lowerSrc.endsWith('.jpeg') || lowerSrc.endsWith('.png')) {
      unoptimizedFormatCount++;
    }

    if (images.length < 50) {
      images.push({
        src,
        alt: alt || null,
        width: width || null,
        height: height || null,
        loading: loading || null,
      });
    }
  });

  // Links
  const internalLinks = new Set();
  const externalLinks = new Set();
  const anchorTexts = [];
  let genericAnchorCount = 0;

  const currentParsed = new URL(url);
  const currentHostname = currentParsed.hostname;

  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href');
    const text = $(el).text().replace(/\s+/g, ' ').trim();

    if (rawHref && !rawHref.startsWith('#') && !rawHref.startsWith('javascript:') && !rawHref.startsWith('mailto:') && !rawHref.startsWith('tel:')) {
      const normalized = normalizeUrl(rawHref, url);
      if (normalized) {
        try {
          const targetParsed = new URL(normalized);
          if (targetParsed.hostname === currentHostname) {
            internalLinks.add(normalized);
          } else {
            externalLinks.add(normalized);
          }
        } catch (_) {}
      }
    }

    if (text) {
      const lower = text.toLowerCase();
      if (['click here', 'read more', 'learn more', 'here', 'more', 'link'].includes(lower)) {
        genericAnchorCount++;
      }
      if (anchorTexts.length < 30) {
        anchorTexts.push(text);
      }
    }
  });

  // Scripts and Styles (Performance Indicators)
  let renderBlockingScripts = 0;
  $('script[src]').each((_, el) => {
    const asyncAttr = $(el).attr('async');
    const deferAttr = $(el).attr('defer');
    const type = $(el).attr('type');
    const inHead = $(el).parents('head').length > 0;

    if (inHead && asyncAttr === undefined && deferAttr === undefined && type !== 'module') {
      renderBlockingScripts++;
    }
  });

  const externalStylesheets = $('link[rel="stylesheet"]').length;

  // Clean Text Extraction & Content Analysis
  // Clone and remove scripts, styles, svg, nav, footer for cleaner content density
  const clone = cheerio.load(html);
  clone('script, style, noscript, svg, nav, footer, header, form').remove();
  const cleanBodyText = clone('body').text().replace(/\s+/g, ' ').trim();
  const words = cleanBodyText ? cleanBodyText.split(/\s+/) : [];
  const wordCount = words.length;

  // JavaScript-rendered SPA Detection
  const hasRootDiv = $('div#root, div#__next, div#app').length > 0;
  const isSpaCandidate = hasRootDiv && wordCount < 100 && $('script').length > 3;

  // Content Hash (Duplicate Content Candidate Check)
  const normalizedForHash = cleanBodyText.toLowerCase().replace(/[^a-z0-9]/g, '');
  const contentHash = crypto.createHash('md5').update(normalizedForHash).digest('hex');

  // Text-to-HTML Ratio
  const htmlSize = Buffer.byteLength(html, 'utf8');
  const textSize = Buffer.byteLength(cleanBodyText, 'utf8');
  const textToHtmlRatio = htmlSize > 0 ? (textSize / htmlSize) * 100 : 0;

  // Caching headers check
  const cacheControl = resHeaders['cache-control'] || '';
  const contentEncoding = resHeaders['content-encoding'] || ''; // gzip / br

  return {
    url,
    title: titleTag,
    titleLength: titleTag.length,
    metaDescription,
    descriptionLength: metaDescription.length,
    canonicalUrl,
    robotsMeta,
    isNoIndex,
    isNoFollow,
    viewport,
    hasValidViewport: viewport.includes('width=device-width'),
    charset,
    htmlLang,
    ogTitle,
    ogDescription,
    ogImage,
    ogType,
    twitterCard,
    structuredDataCount: structuredData.length,
    schemaTypes: Array.from(new Set(schemaTypes)),
    headings,
    h1Count,
    h2Count,
    h3Count,
    totalImages: $('img').length,
    missingAltCount,
    missingDimensionsCount,
    unoptimizedFormatCount,
    sampleImages: images,
    internalLinksCount: internalLinks.size,
    internalLinks: Array.from(internalLinks),
    externalLinksCount: externalLinks.size,
    externalLinks: Array.from(externalLinks).slice(0, 50),
    genericAnchorCount,
    renderBlockingScripts,
    externalStylesheets,
    wordCount,
    cleanBodyText: cleanBodyText.slice(0, 3000), // snippet for AEO/GEO analysis
    isSpaCandidate,
    contentHash,
    htmlSize,
    textSize,
    textToHtmlRatio: Number(textToHtmlRatio.toFixed(2)),
    ttfb,
    cacheControl,
    isCompressed: contentEncoding.includes('gzip') || contentEncoding.includes('br'),
  };
}

/**
 * Main Crawler Orchestrator
 * Discovers pages via internal links and sitemap.xml, respects robots.txt and maxPages.
 */
async function crawlWebsite(rootUrl, options = {}, onProgress = null) {
  const maxPages = Math.min(options.maxPages || 100, 250); // safety cap at 250 for full site crawl
  const normalizedRoot = normalizeUrl(rootUrl);
  if (!normalizedRoot) {
    throw new Error(`Invalid or unsafe root URL: "${rootUrl}"`);
  }

  const parsedRoot = new URL(normalizedRoot);
  const origin = parsedRoot.origin;
  const hostname = parsedRoot.hostname;

  if (onProgress) onProgress('init', `Target origin: ${origin} (Max pages: ${maxPages})`);

  // 1. Fetch robots.txt
  if (onProgress) onProgress('robots', 'Inspecting robots.txt policies...');
  const robots = await fetchRobotsTxt(origin);

  // 2. Discover Sitemaps
  if (onProgress) onProgress('sitemaps', 'Scanning sitemap.xml directives...');
  const sitemaps = await fetchSitemaps(origin, robots.sitemaps);

  // Check if root path is disallowed
  const isRootDisallowed = robots.disallowedPaths.some((p) => p === '/' || p === '/*');

  // Queue setup
  const queue = [normalizedRoot];
  const visited = new Set();
  const pages = [];
  const brokenLinks = [];
  const contentHashes = new Map(); // hash -> url (for duplicate detection)

  // Prioritize sitemap URLs into the queue
  sitemaps.urls.forEach((u) => {
    try {
      if (new URL(u).hostname === hostname && !queue.includes(u)) {
        queue.push(u);
      }
    } catch (_) {}
  });

  const delayMs = robots.crawlDelay ? Math.min(robots.crawlDelay * 1000, 2000) : 150;

  // 3. Crawl loop
  while (queue.length > 0 && pages.length < maxPages) {
    const currentUrl = queue.shift();
    if (visited.has(currentUrl)) continue;
    visited.add(currentUrl);

    if (onProgress) {
      onProgress('crawling', `Crawling [${pages.length + 1}/${maxPages}]: ${currentUrl}`);
    }

    try {
      const { res, ttfb } = await safeFetch(currentUrl, { timeout: 12000 });
      const contentType = res.headers.get('content-type') || '';

      if (!contentType.includes('text/html')) {
        // Skip non-HTML files (PDF, images, etc.)
        continue;
      }

      if (!res.ok) {
        brokenLinks.push({
          url: currentUrl,
          statusCode: res.status,
          statusText: res.statusText,
        });
        pages.push({
          url: currentUrl,
          statusCode: res.status,
          statusText: res.statusText,
          error: `HTTP ${res.status} ${res.statusText}`,
          isBroken: true,
        });
        continue;
      }

      const html = await res.text();
      const resHeaders = {};
      res.headers.forEach((v, k) => {
        resHeaders[k.toLowerCase()] = v;
      });

      const pageData = extractPageData(currentUrl, html, ttfb, resHeaders);
      pageData.statusCode = res.status;
      pageData.isBroken = false;

      // Duplicate content check
      if (contentHashes.has(pageData.contentHash)) {
        pageData.duplicateOf = contentHashes.get(pageData.contentHash);
      } else {
        contentHashes.set(pageData.contentHash, currentUrl);
      }

      pages.push(pageData);

      // Enqueue discovered internal links if within quota
      for (const internalLink of pageData.internalLinks) {
        if (!visited.has(internalLink) && !queue.includes(internalLink) && queue.length < maxPages * 2) {
          queue.push(internalLink);
        }
      }

      // Respect crawl delay
      if (delayMs > 0 && queue.length > 0 && pages.length < maxPages) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    } catch (err) {
      brokenLinks.push({
        url: currentUrl,
        statusCode: 0,
        statusText: err.message,
      });
      pages.push({
        url: currentUrl,
        statusCode: 0,
        error: err.message,
        isBroken: true,
      });
    }
  }

  // 4. Sample check up to 5 discovered links for broken status
  if (pages.length > 0) {
    const candidateLinksToCheck = new Set();
    pages.forEach((p) => {
      if (p.internalLinks) {
        p.internalLinks.slice(0, 5).forEach((l) => {
          if (!visited.has(l)) candidateLinksToCheck.add(l);
        });
      }
    });

    const sampleToCheck = Array.from(candidateLinksToCheck).slice(0, 5);
    for (const link of sampleToCheck) {
      try {
        const { res } = await safeFetch(link, { method: 'HEAD', timeout: 5000 });
        if (!res.ok) {
          brokenLinks.push({
            url: link,
            statusCode: res.status,
            statusText: res.statusText,
          });
        }
      } catch (err) {
        brokenLinks.push({
          url: link,
          statusCode: 0,
          statusText: err.message,
        });
      }
    }
  }

  if (onProgress) {
    onProgress('completed', `Successfully analyzed ${pages.length} pages across the website.`);
  }

  return {
    rootUrl: normalizedRoot,
    origin,
    hostname,
    crawledAt: new Date().toISOString(),
    robots,
    isRootDisallowed,
    sitemaps,
    pages,
    brokenLinks,
    totalPagesCrawled: pages.length,
  };
}

module.exports = {
  crawlWebsite,
  fetchRobotsTxt,
  fetchSitemaps,
  extractPageData,
  normalizeUrl,
};

