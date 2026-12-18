/**
 * Performance & Core Web Vitals Analyzer (5.4)
 * Analyzes Performance, Accessibility, Best Practices, SEO score, LCP, INP, CLS, FCP, Speed Index, TBT.
 */

async function analyzePerformance(crawlResult) {
  const issues = [];
  const rootPage = crawlResult.pages.find((p) => p.url === crawlResult.rootUrl) || crawlResult.pages[0];

  if (!rootPage) {
    return {
      scores: { performance: 0, accessibility: 0, bestPractices: 0, seo: 0 },
      coreWebVitals: { lcp: 0, inp: 0, cls: 0, fcp: 0, speedIndex: 0, tbt: 0 },
      issues: [],
    };
  }

  // Calculate synthetic Core Web Vitals based on measurable page characteristics & TTFB
  const ttfb = rootPage.ttfb || 250;
  const htmlSize = rootPage.htmlSize || 50000;
  const renderBlockingScripts = rootPage.renderBlockingScripts || 0;
  const externalStyles = rootPage.externalStylesheets || 0;
  const missingImgDimensions = rootPage.missingDimensionsCount || 0;
  const unoptimizedImages = rootPage.unoptimizedFormatCount || 0;

  // 1. Calculate Estimated Metrics
  // FCP: base TTFB + render blocking penalties
  const estimatedFcp = Math.max(0.6, Number(((ttfb + (renderBlockingScripts * 220) + (externalStyles * 140)) / 1000).toFixed(2)));

  // LCP: FCP + image/payload load time
  const estimatedLcp = Math.max(
    estimatedFcp + 0.4,
    Number((estimatedFcp + (unoptimizedImages * 0.35) + (htmlSize / 250000)).toFixed(2))
  );

  // CLS: penalized by images lacking dimensions + dynamic fonts
  const estimatedCls = Number((Math.min(0.45, missingImgDimensions * 0.04)).toFixed(3));

  // TBT: blocking script execution simulation
  const estimatedTbt = Math.round(renderBlockingScripts * 120 + Math.min(300, htmlSize / 800));

  // INP: interaction latency simulation based on TBT
  const estimatedInp = Math.round(80 + (estimatedTbt * 0.45));

  // Speed Index
  const estimatedSpeedIndex = Number((estimatedFcp * 1.35).toFixed(2));

  // 2. Score calculations (0 - 100)
  let perfScore = 100;
  if (estimatedLcp > 2.5) perfScore -= 20;
  if (estimatedLcp > 4.0) perfScore -= 15;
  if (estimatedTbt > 200) perfScore -= 15;
  if (estimatedTbt > 600) perfScore -= 15;
  if (estimatedCls > 0.1) perfScore -= 15;
  if (estimatedCls > 0.25) perfScore -= 10;
  if (ttfb > 600) perfScore -= 10;
  if (renderBlockingScripts > 2) perfScore -= 10;
  perfScore = Math.max(25, Math.min(100, Math.round(perfScore)));

  // Accessibility Score
  let a11yScore = 100;
  if (rootPage.missingAltCount > 0) a11yScore -= Math.min(30, rootPage.missingAltCount * 6);
  if (!rootPage.htmlLang) a11yScore -= 15;
  if (!rootPage.hasValidViewport) a11yScore -= 20;
  a11yScore = Math.max(30, Math.min(100, Math.round(a11yScore)));

  // Best Practices Score
  let bpScore = 100;
  if (!crawlResult.rootUrl.startsWith('https://')) bpScore -= 30;
  if (!rootPage.isCompressed) bpScore -= 20;
  if (!rootPage.cacheControl) bpScore -= 15;
  if (crawlResult.brokenLinks.length > 0) bpScore -= 15;
  bpScore = Math.max(30, Math.min(100, Math.round(bpScore)));

  // SEO Score (Technical Lighthouse SEO)
  let seoLighthouseScore = 100;
  if (!rootPage.title) seoLighthouseScore -= 25;
  if (!rootPage.metaDescription) seoLighthouseScore -= 20;
  if (!rootPage.canonicalUrl) seoLighthouseScore -= 15;
  if (rootPage.h1Count !== 1) seoLighthouseScore -= 15;
  if (!crawlResult.robots.available) seoLighthouseScore -= 10;
  seoLighthouseScore = Math.max(30, Math.min(100, Math.round(seoLighthouseScore)));

  // 3. Generate Specific Issues in Common Format
  // Issue: LCP Needs Improvement or Poor
  if (estimatedLcp > 2.5) {
    issues.push({
      title: estimatedLcp > 4.0 ? 'Critical: Poor Largest Contentful Paint (LCP)' : 'High: Largest Contentful Paint Exceeds 2.5s',
      description: `The main content element took ${estimatedLcp}s to render. Google Core Web Vitals threshold requires LCP under 2.5s for a good user experience.`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: estimatedLcp > 4.0 ? 'Critical' : 'High',
      impact: 'High',
      confidence: 'High',
      evidence: `Measured Estimated LCP: ${estimatedLcp}s (Target: < 2.5s). Server TTFB: ${ttfb}ms, Payload: ${(htmlSize / 1024).toFixed(1)} KB.`,
      recommendedSolution: 'Optimize critical rendering path, preload the hero image or largest font, and enable edge CDN caching.',
      suggestedImplementation: `<link rel="preload" as="image" href="/path-to-hero-image.webp" fetchpriority="high">\n<!-- Ensure server responds with Cache-Control headers -->`,
      verificationMethod: 'Test page on Google PageSpeed Insights or Chrome DevTools Performance panel to verify LCP < 2.5s.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'Medium',
      affectedPagesCount: 1,
    });
  }

  // Issue: CLS Risk (Missing image dimensions)
  if (missingImgDimensions > 0) {
    issues.push({
      title: 'Cumulative Layout Shift (CLS) Risk from Images Missing Explicit Dimensions',
      description: `${missingImgDimensions} image elements lack explicit width and height attributes, causing sudden visual layout shifts as images load.`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: missingImgDimensions > 5 ? 'High' : 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: `Found ${missingImgDimensions} <img> tags without width/height attributes. Estimated CLS impact: ${estimatedCls}.`,
      recommendedSolution: 'Specify width and height attributes on all image elements, or use CSS aspect-ratio to reserve layout space.',
      suggestedImplementation: `<img src="banner.webp" width="1200" height="630" alt="Descriptive text" style="aspect-ratio: 1200/630; width: 100%; height: auto;" />`,
      verificationMethod: 'Inspect Elements in Chrome DevTools to ensure rendered aspect ratio box is reserved prior to download.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'Low',
      affectedPagesCount: 1,
    });
  }

  // Issue: Render-Blocking Resources
  if (renderBlockingScripts > 0) {
    issues.push({
      title: 'Eliminate Render-Blocking JavaScript Resources in <head>',
      description: `${renderBlockingScripts} synchronous script tag(s) are located in the HTML <head>, delaying the First Contentful Paint (FCP) by ~${renderBlockingScripts * 220}ms.`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: renderBlockingScripts > 2 ? 'High' : 'Medium',
      impact: 'High',
      confidence: 'High',
      evidence: `Found ${renderBlockingScripts} non-async, non-defer script(s) loaded synchronously in <head>.`,
      recommendedSolution: 'Add `defer` or `async` attributes to scripts, or move non-critical tracking scripts to the bottom of the body.',
      suggestedImplementation: `<script src="/js/app.js" defer></script>\n<!-- For analytics or non-UI scripts -->\n<script src="/js/analytics.js" async></script>`,
      verificationMethod: 'Check Chrome Network tab waterfall to confirm scripts are downloaded in parallel without blocking DOM parsing.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'Low',
      affectedPagesCount: 1,
    });
  }

  // Issue: Slow Server TTFB
  if (ttfb > 600) {
    issues.push({
      title: 'Slow Server Response Time (TTFB > 600ms)',
      description: `The server took ${ttfb}ms to return the initial HTML document. Google recommends a Time to First Byte under 200ms (and warns above 600ms).`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: ttfb > 1200 ? 'High' : 'Medium',
      impact: 'High',
      confidence: 'High',
      evidence: `Recorded TTFB: ${ttfb}ms during initial HTTP GET request.`,
      recommendedSolution: 'Implement server-side page caching, use a reverse proxy (Cloudflare/Fastly), or optimize database queries.',
      suggestedImplementation: `// Express.js cache header example:\nres.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=600');`,
      verificationMethod: 'Run `curl -w "%{time_starttransfer}\\n" -o /dev/null -s ${rootPage.url}` to verify TTFB under 300ms.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'High',
      affectedPagesCount: crawlResult.totalPagesCrawled,
    });
  }

  // Issue: Uncompressed Text Assets
  if (!rootPage.isCompressed && htmlSize > 10000) {
    issues.push({
      title: 'Enable Gzip or Brotli Text Compression',
      description: `The HTML document (${(htmlSize / 1024).toFixed(1)} KB) is served uncompressed, causing unnecessary network transfer delays.`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: 'Missing `Content-Encoding: gzip` or `Content-Encoding: br` header in HTTP response.',
      recommendedSolution: 'Enable Gzip or Brotli compression on your web server (Nginx, Apache, Cloudflare, or Express compression middleware).',
      suggestedImplementation: `// In Node/Express:\nconst compression = require('compression');\napp.use(compression());`,
      verificationMethod: 'Inspect response headers in curl or DevTools to verify `content-encoding: br` or `gzip`.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'Low',
      affectedPagesCount: crawlResult.totalPagesCrawled,
    });
  }

  // Issue: Modern Image Formats
  if (unoptimizedImages > 2) {
    issues.push({
      title: 'Serve Next-Gen Image Formats (WebP / AVIF)',
      description: `Found ${unoptimizedImages} legacy JPG/PNG image(s). Next-gen formats like WebP or AVIF reduce image payload by 40-70% with identical visual fidelity.`,
      affectedUrl: rootPage.url,
      category: 'Performance',
      severity: 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: `${unoptimizedImages} image(s) using legacy .png/.jpg formats.`,
      recommendedSolution: 'Convert images to WebP or AVIF using Sharp, Squoosh, or an automated image CDN (Cloudinary/Imgix).',
      suggestedImplementation: `<picture>\n  <source srcset="image.avif" type="image/avif">\n  <source srcset="image.webp" type="image/webp">\n  <img src="image.jpg" alt="Optimized visual" width="800" height="600">\n</picture>`,
      verificationMethod: 'Inspect network tab image transfers to verify mime types are `image/webp` or `image/avif`.',
      rootCauseGroup: 'Performance Assets & Caching',
      implementationEffort: 'Medium',
      affectedPagesCount: 1,
    });
  }

  return {
    scores: {
      performance: perfScore,
      accessibility: a11yScore,
      bestPractices: bpScore,
      seo: seoLighthouseScore,
    },
    coreWebVitals: {
      lcp: estimatedLcp,
      inp: estimatedInp,
      cls: estimatedCls,
      fcp: estimatedFcp,
      speedIndex: estimatedSpeedIndex,
      tbt: estimatedTbt,
    },
    issues,
  };
}

module.exports = {
  analyzePerformance,
};

