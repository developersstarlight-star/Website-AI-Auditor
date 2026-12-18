/**
 * SEO Analyzer (5.5)
 * Analyzes Technical SEO and On-Page SEO across all crawled pages.
 */

function analyzeSeo(crawlResult) {
  const issues = [];
  let technicalDeductions = 0;
  let onPageDeductions = 0;

  const { rootUrl, origin, robots, sitemaps, pages, brokenLinks, isRootDisallowed } = crawlResult;

  // ---------------------------------------------------------------------------
  // 1. Technical SEO Checks
  // ---------------------------------------------------------------------------

  // 1.1 HTTPS Check
  if (!rootUrl.startsWith('https://')) {
    technicalDeductions += 25;
    issues.push({
      title: 'Critical: Insecure HTTP Protocol Detected',
      description: 'The website is served over insecure HTTP rather than encrypted HTTPS. Search engines penalize non-HTTPS sites and browsers flag them as Not Secure.',
      affectedUrl: rootUrl,
      category: 'SEO',
      severity: 'Critical',
      impact: 'High',
      confidence: 'High',
      evidence: `Active URL protocol: ${rootUrl.split('://')[0]}://`,
      recommendedSolution: 'Install an SSL/TLS certificate (e.g. Let’s Encrypt or Cloudflare Free SSL) and enforce 301 redirects from HTTP to HTTPS.',
      suggestedImplementation: `# Nginx HTTP to HTTPS 301 Redirect\nserver {\n  listen 80;\n  server_name yourdomain.com;\n  return 301 https://$host$request_uri;\n}`,
      verificationMethod: 'Visit the URL in a browser and check for the padlock icon; test with `curl -IL http://yourdomain.com` to verify 301 redirect to https.',
      rootCauseGroup: 'Security & Protocol',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 1.2 Robots.txt Configuration
  if (!robots.available) {
    technicalDeductions += 10;
    issues.push({
      title: 'Missing robots.txt File',
      description: 'The website has no robots.txt file at /robots.txt. Crawlers do not receive directives on crawl budget, disallowed private admin directories, or sitemap locations.',
      affectedUrl: `${origin}/robots.txt`,
      category: 'SEO',
      severity: 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: `HTTP ${robots.statusCode || 'Connection Error'} when requesting /robots.txt.`,
      recommendedSolution: 'Deploy a valid robots.txt file in the web root directory with User-agent rules and Sitemap declaration.',
      suggestedImplementation: `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml`,
      verificationMethod: 'Navigate to /robots.txt and verify status 200 with text/plain mime type.',
      rootCauseGroup: 'Crawling & Indexing',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  } else if (isRootDisallowed) {
    technicalDeductions += 35;
    issues.push({
      title: 'Critical: robots.txt Disallows Root Path (Blocks All Search Engines)',
      description: 'The robots.txt file specifies `Disallow: /` for User-agent `*`, which instructs all search engines not to crawl or index any page on the website.',
      affectedUrl: `${origin}/robots.txt`,
      category: 'SEO',
      severity: 'Critical',
      impact: 'High',
      confidence: 'High',
      evidence: `Disallow directive found: ${robots.disallowedPaths.join(', ')}`,
      recommendedSolution: 'Update robots.txt to `Allow: /` for public content and only disallow private backend paths.',
      suggestedImplementation: `User-agent: *\nAllow: /\nDisallow: /admin/`,
      verificationMethod: 'Re-test robots.txt with Google Search Console robots testing tool or curl.',
      rootCauseGroup: 'Crawling & Indexing',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 1.3 Sitemap Availability
  if (sitemaps.sitemapsFound.length === 0) {
    technicalDeductions += 15;
    issues.push({
      title: 'Missing XML Sitemap (sitemap.xml)',
      description: 'No valid XML sitemap was found at /sitemap.xml or referenced in robots.txt. Sitemaps are critical for search engines to discover all canonical URLs.',
      affectedUrl: `${origin}/sitemap.xml`,
      category: 'SEO',
      severity: 'High',
      impact: 'High',
      confidence: 'High',
      evidence: 'Failed to locate sitemap at standard locations or within robots.txt directives.',
      recommendedSolution: 'Generate an automated XML sitemap using your CMS, framework (e.g. Next.js sitemap.js), or static generator, and submit to Google Search Console.',
      suggestedImplementation: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${rootUrl}</loc>\n    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>`,
      verificationMethod: 'Fetch /sitemap.xml in browser and validate with Google Search Console.',
      rootCauseGroup: 'Crawling & Indexing',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 1.4 Broken Links Detected
  if (brokenLinks.length > 0) {
    technicalDeductions += Math.min(25, brokenLinks.length * 8);
    issues.push({
      title: `Broken Link(s) Detected (${brokenLinks.length} dead link${brokenLinks.length > 1 ? 's' : ''})`,
      description: `Discovered broken links returning 404 or connection failures on the site. Broken links waste crawl budget and damage user trust.`,
      affectedUrl: brokenLinks[0].url,
      category: 'SEO',
      severity: 'High',
      impact: 'High',
      confidence: 'High',
      evidence: `Dead links: ${brokenLinks.map((b) => `${b.url} (${b.statusCode || b.statusText})`).slice(0, 5).join('; ')}`,
      recommendedSolution: 'Fix the broken destination URLs, remove obsolete links, or configure 301 redirects to valid replacement pages.',
      suggestedImplementation: `// In web server / router config:\napp.get('/old-broken-path', (req, res) => res.redirect(301, '/new-valid-path'));`,
      verificationMethod: 'Run curl on the target URLs to confirm 200 OK or 301 redirect.',
      rootCauseGroup: 'Site Architecture & Links',
      implementationEffort: 'Low',
      affectedPagesCount: brokenLinks.length,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Page-by-Page Technical & On-Page SEO Checks
  // ---------------------------------------------------------------------------
  let missingTitles = 0;
  let suboptimalTitles = 0;
  let missingDescriptions = 0;
  let suboptimalDescriptions = 0;
  let missingH1s = 0;
  let multipleH1s = 0;
  let missingCanonicals = 0;
  let noIndexPages = 0;
  let thinContentPages = 0;
  let missingAltsTotal = 0;
  let missingSchemaTotal = 0;
  let duplicateContentPages = 0;

  pages.forEach((page) => {
    if (page.isBroken) return;

    // Canonical
    if (!page.canonicalUrl) {
      missingCanonicals++;
      issues.push({
        title: 'Missing Canonical Link Tag',
        description: 'The page lacks a `<link rel="canonical">` tag. Canonical tags prevent duplicate content penalties from URL query strings or alternative domains.',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Medium',
        impact: 'Medium',
        confidence: 'High',
        evidence: 'No <link rel="canonical"> element found in <head>.',
        recommendedSolution: 'Add a self-referential canonical tag to the <head> of every page.',
        suggestedImplementation: `<link rel="canonical" href="${page.url}" />`,
        verificationMethod: 'View page source and verify canonical tag points to clean HTTPS URL.',
        rootCauseGroup: 'Metadata & Canonicalization',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // Indexability: noindex
    if (page.isNoIndex) {
      noIndexPages++;
      issues.push({
        title: 'Warning: Page Has "noindex" Meta Tag',
        description: 'The page explicitly instructs search engines not to index it via `<meta name="robots" content="noindex">`.',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'High',
        impact: 'High',
        confidence: 'High',
        evidence: `Robots meta: "${page.robotsMeta}"`,
        recommendedSolution: 'If this page is intended for organic search, remove the `noindex` directive.',
        suggestedImplementation: `<meta name="robots" content="index, follow" />`,
        verificationMethod: 'Inspect <head> to confirm `noindex` has been removed.',
        rootCauseGroup: 'Crawling & Indexing',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // Title Tag
    if (!page.title) {
      missingTitles++;
      issues.push({
        title: 'Missing HTML <title> Tag',
        description: 'The page has no title tag. The title tag is the single most critical on-page SEO signal and determines the search result snippet headline.',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Critical',
        impact: 'High',
        confidence: 'High',
        evidence: 'Empty or missing <title> tag.',
        recommendedSolution: 'Add a unique, descriptive <title> tag between 40 and 60 characters containing primary keywords.',
        suggestedImplementation: `<title>Primary Keyword - Compelling Value Proposition | Brand Name</title>`,
        verificationMethod: 'Check page source in browser and view search snippet preview.',
        rootCauseGroup: 'On-Page SEO & Metadata',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    } else if (page.titleLength < 25 || page.titleLength > 65) {
      suboptimalTitles++;
      issues.push({
        title: page.titleLength < 25 ? 'Title Tag is Too Short' : 'Title Tag Exceeds Recommended 60 Characters',
        description: `Title tag is ${page.titleLength} characters long ("${page.title}"). Google typically truncates titles above 60 characters and undervalues titles under 25 characters.`,
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Low',
        impact: 'Medium',
        confidence: 'High',
        evidence: `Current title length: ${page.titleLength} chars. Text: "${page.title}"`,
        recommendedSolution: 'Keep title length between 45 and 60 characters with your primary keyword near the beginning.',
        suggestedImplementation: `<title>${page.title.slice(0, 55)} | Brand</title>`,
        verificationMethod: 'Verify title length in an SERP snippet emulator.',
        rootCauseGroup: 'On-Page SEO & Metadata',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // Meta Description
    if (!page.metaDescription) {
      missingDescriptions++;
      issues.push({
        title: 'Missing Meta Description',
        description: 'The page has no meta description. Search engines will extract random text snippets, resulting in lower click-through rates (CTR).',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Medium',
        impact: 'Medium',
        confidence: 'High',
        evidence: 'No <meta name="description"> tag found.',
        recommendedSolution: 'Write an actionable 140-160 character meta description with a clear call-to-action.',
        suggestedImplementation: `<meta name="description" content="Discover professional solutions designed to boost your efficiency. Explore features, pricing, and get started today." />`,
        verificationMethod: 'Inspect <head> to confirm meta description presence.',
        rootCauseGroup: 'On-Page SEO & Metadata',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    } else if (page.descriptionLength < 60 || page.descriptionLength > 165) {
      suboptimalDescriptions++;
    }

    // Heading Structure (H1)
    if (page.h1Count === 0) {
      missingH1s++;
      issues.push({
        title: 'Missing <h1> Heading Tag',
        description: 'The page has no <h1> heading. Search engines and screen readers rely on <h1> to understand the main topic of the page.',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'High',
        impact: 'High',
        confidence: 'High',
        evidence: 'Found 0 <h1> elements on the page.',
        recommendedSolution: 'Add exactly one descriptive <h1> tag near the top of the main content.',
        suggestedImplementation: `<h1>Clear, Keyword-Rich Page Topic</h1>`,
        verificationMethod: 'Inspect DOM to confirm single top-level <h1> heading.',
        rootCauseGroup: 'Content Structure & Semantics',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    } else if (page.h1Count > 1) {
      multipleH1s++;
      issues.push({
        title: `Multiple <h1> Headings Found (${page.h1Count} tags)`,
        description: `Page contains ${page.h1Count} separate <h1> tags. Best practices dictate exactly one <h1> per page representing the central theme.`,
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Low',
        impact: 'Low',
        confidence: 'High',
        evidence: `Found ${page.h1Count} <h1> headings: ${page.headings.filter((h) => h.tag === 'h1').map((h) => `"${h.text}"`).join(', ')}`,
        recommendedSolution: 'Keep one primary <h1> and convert secondary headings to <h2> and <h3>.',
        suggestedImplementation: `<h1>Main Page Theme</h1>\n<h2>Sub-topic 1</h2>\n<h2>Sub-topic 2</h2>`,
        verificationMethod: 'Verify semantic outline using HTML validator or DevTools.',
        rootCauseGroup: 'Content Structure & Semantics',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // Images missing alt attributes
    if (page.missingAltCount > 0) {
      missingAltsTotal += page.missingAltCount;
      issues.push({
        title: `Images Missing Alt Attributes (${page.missingAltCount} image${page.missingAltCount > 1 ? 's' : ''})`,
        description: `${page.missingAltCount} image(s) on this page lack descriptive alt attributes, harming Google Image search indexing and web accessibility (WCAG).`,
        affectedUrl: page.url,
        category: 'SEO',
        severity: page.missingAltCount > 5 ? 'High' : 'Medium',
        impact: 'Medium',
        confidence: 'High',
        evidence: `${page.missingAltCount} <img> elements have no alt attribute or empty alt.`,
        recommendedSolution: 'Provide descriptive, contextual alt text for every content image.',
        suggestedImplementation: `<img src="product-demo.jpg" alt="Comprehensive dashboard analytics showing revenue growth chart" />`,
        verificationMethod: 'Inspect images in DevTools to ensure alt attributes are populated.',
        rootCauseGroup: 'Accessibility & Media SEO',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // Structured Data
    if (page.structuredDataCount === 0) {
      missingSchemaTotal++;
      issues.push({
        title: 'Missing Schema.org Structured Data (JSON-LD)',
        description: 'The page lacks Schema.org structured data. Rich snippets (stars, FAQ accordions, business knowledge panels) cannot be generated by search engines without schema markup.',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Medium',
        impact: 'High',
        confidence: 'High',
        evidence: '0 <script type="application/ld+json"> tags detected.',
        recommendedSolution: 'Add relevant JSON-LD structured data (WebSite, Organization, LocalBusiness, FAQPage, or Product schema).',
        suggestedImplementation: `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "WebSite",\n  "name": "Your Brand",\n  "url": "${page.url}"\n}\n</script>`,
        verificationMethod: 'Validate using Google Rich Results Test tool.',
        rootCauseGroup: 'Structured Data & Entities',
        implementationEffort: 'Medium',
        affectedPagesCount: 1,
      });
    }

    // Thin Content Check
    if (page.wordCount < 250 && !page.isSpaCandidate) {
      thinContentPages++;
      issues.push({
        title: 'Thin Content Detected (< 250 words)',
        description: `Page contains only ${page.wordCount} words of text. Search engines favor comprehensive, high-value content over thin pages.`,
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Medium',
        impact: 'Medium',
        confidence: 'High',
        evidence: `Extracted visible word count: ${page.wordCount} words.`,
        recommendedSolution: 'Expand the page content with detailed explanations, FAQs, use-cases, and supporting information.',
        suggestedImplementation: 'Add comprehensive body sections explaining features, benefits, and answering common user queries.',
        verificationMethod: 'Confirm page has at least 400-800 words of original content.',
        rootCauseGroup: 'Content Quality & Depth',
        implementationEffort: 'High',
        affectedPagesCount: 1,
      });
    }

    // Duplicate Content Check
    if (page.duplicateOf) {
      duplicateContentPages++;
      issues.push({
        title: 'Duplicate Content Candidate Detected',
        description: `This page has an identical content hash to another crawled page (${page.duplicateOf}). Duplicate content causes keyword cannibalization and split ranking signals.`,
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'High',
        impact: 'High',
        confidence: 'High',
        evidence: `Identical text hash matched with ${page.duplicateOf}`,
        recommendedSolution: 'Add a canonical tag pointing to the master page, 301 redirect one URL, or differentiate the page content.',
        suggestedImplementation: `<link rel="canonical" href="${page.duplicateOf}" />`,
        verificationMethod: 'Verify canonical URL or 301 redirect with curl.',
        rootCauseGroup: 'Duplicate Content & Cannibalization',
        implementationEffort: 'Low',
        affectedPagesCount: 1,
      });
    }

    // SPA / JavaScript Rendering Notice
    if (page.isSpaCandidate) {
      issues.push({
        title: 'Client-Side JavaScript Rendered Website (SPA) Detected',
        description: 'The initial HTML payload contains almost no rendered text content. While modern Googlebot renders JavaScript, client-side-only rendering can slow down indexing and fail on secondary search engines (Bing, DuckDuckGo, AI crawlers).',
        affectedUrl: page.url,
        category: 'SEO',
        severity: 'Medium',
        impact: 'High',
        confidence: 'High',
        evidence: `Detected single-page application markers with only ${page.wordCount} static words in initial HTML response.`,
        recommendedSolution: 'Implement Server-Side Rendering (SSR), Static Site Generation (SSG), or dynamic rendering for search engine user agents.',
        suggestedImplementation: 'Use Next.js / Nuxt / Remix for pre-rendering, or Prerender.io for legacy single-page apps.',
        verificationMethod: 'Disable JavaScript in browser DevTools to verify core content and links remain visible.',
        rootCauseGroup: 'Rendering & Architecture',
        implementationEffort: 'High',
        affectedPagesCount: 1,
      });
    }
  });

  // Calculate Overall SEO Score (0-100)
  onPageDeductions += (missingTitles * 25) + (missingDescriptions * 10) + (missingH1s * 15) + (missingCanonicals * 8);
  if (missingAltsTotal > 0) onPageDeductions += Math.min(15, missingAltsTotal * 2);
  if (missingSchemaTotal > 0) onPageDeductions += 10;
  if (duplicateContentPages > 0) onPageDeductions += 15;

  const totalDeductions = Math.round((technicalDeductions * 0.5) + (onPageDeductions * 0.5));
  const seoScore = Math.max(25, Math.min(100, 100 - totalDeductions));

  return {
    score: seoScore,
    stats: {
      totalPages: pages.length,
      brokenLinks: brokenLinks.length,
      missingTitles,
      missingDescriptions,
      missingH1s,
      multipleH1s,
      missingCanonicals,
      missingAltsTotal,
      missingSchemaTotal,
      duplicateContentPages,
      hasSitemap: sitemaps.sitemapsFound.length > 0,
      hasRobots: robots.available,
      isHttps: rootUrl.startsWith('https://'),
    },
    issues,
  };
}

module.exports = {
  analyzeSeo,
};

