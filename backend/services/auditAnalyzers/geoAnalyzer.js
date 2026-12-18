/**
 * Generative Engine Optimization (GEO) Analyzer (5.7)
 * Evaluates generative AI search readiness (Perplexity, ChatGPT Search, Claude, Google AI Overviews)
 * using observable content and technical indicators.
 *
 * NOTE: The platform does not promise guaranteed AI search citations or rankings.
 */

function analyzeGeo(crawlResult) {
  const issues = [];
  let geoScore = 100;

  const { pages, rootUrl, origin } = crawlResult;
  const rootPage = pages.find((p) => p.url === rootUrl) || pages[0];

  if (!rootPage) {
    return {
      score: 50,
      disclaimer: 'Generative Engine Optimization evaluates observable content structure and technical indicators. It does not promise guaranteed AI search citations or rankings.',
      issues: [],
    };
  }

  // 1. Supporting Evidence & Numerical Data Points
  const combinedText = pages.map((p) => p.cleanBodyText || '').join(' ');
  const numericStatsMatch = combinedText.match(/\b\d+(\.\d+)?(%|x|\s?percent|\s?users|\s?k|\s?million|\s?billion|\s?hours|\s?days)\b/gi) || [];
  const statsCount = numericStatsMatch.length;

  if (statsCount < 2) {
    geoScore -= 15;
    issues.push({
      title: 'Lack of Supporting Numerical Evidence and Statistics (GEO Signal)',
      description: 'Generative AI engines (Perplexity, ChatGPT Search) heavily favor citing sources that contain concrete statistics, metrics, benchmark data, and quantifiable proof over generic subjective prose.',
      affectedUrl: rootPage.url,
      category: 'GEO',
      severity: 'Medium',
      impact: 'High',
      confidence: 'High',
      evidence: `Found only ${statsCount} quantifiable data point(s) across crawled content.`,
      recommendedSolution: 'Incorporate verifiable statistics, benchmark numbers, case study results, and quantifiable outcomes throughout your content.',
      suggestedImplementation: '<p>Our solution reduces processing time by <strong>74%</strong> across over <strong>10,000+ transactions</strong> analyzed in 2026.</p>',
      verificationMethod: 'Review copy to ensure each major claim is supported by specific data or percentages.',
      rootCauseGroup: 'Content Quality & Depth',
      implementationEffort: 'Medium',
      affectedPagesCount: pages.length,
    });
  }

  // 2. Source Attribution & External Citations
  const totalExternalLinks = pages.reduce((acc, p) => acc + (p.externalLinksCount || 0), 0);
  if (totalExternalLinks < 1) {
    geoScore -= 12;
    issues.push({
      title: 'Missing External Source Citations & References',
      description: 'Pages contain 0 outbound citations or links to industry research, documentation, or authoritative third-party references. Generative search algorithms evaluate citation graphs to assess domain authority and reliability.',
      affectedUrl: rootPage.url,
      category: 'GEO',
      severity: 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: '0 external reference links found across crawled pages.',
      recommendedSolution: 'Add outbound references to authoritative industry reports, official documentation, or established standards that corroborate your assertions.',
      suggestedImplementation: '<p>According to <a href="https://w3.org/standards" target="_blank" rel="noopener noreferrer">W3C industry standards</a>, semantic HTML ensures high data fidelity.</p>',
      verificationMethod: 'Check outgoing links to verify outbound citation destinations.',
      rootCauseGroup: 'E-E-A-T & Trust Signals',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 3. Organization & E-E-A-T Signals (About Page, Contact, Address)
  const hasAboutLink = pages.some((p) =>
    (p.internalLinks || []).some((l) => /about|team|company|who-we-are/i.test(l))
  );
  const hasContactLink = pages.some((p) =>
    (p.internalLinks || []).some((l) => /contact|support|help/i.test(l))
  );
  const hasOrgSchema = pages.some((p) =>
    (p.schemaTypes || []).some((s) => /Organization|Corporation|LocalBusiness/i.test(s))
  );

  if (!hasAboutLink || !hasOrgSchema) {
    geoScore -= 15;
    issues.push({
      title: 'Missing Organization Schema & Entity Relationship Indicators',
      description: 'LLM knowledge graphs map websites to verified organizations. Lacking Organization schema or linked social entities ("sameAs") makes it difficult for generative models to disambiguate your brand.',
      affectedUrl: rootPage.url,
      category: 'GEO',
      severity: 'High',
      impact: 'High',
      confidence: 'High',
      evidence: `Organization schema present: ${hasOrgSchema ? 'Yes' : 'No'}. About page detected: ${hasAboutLink ? 'Yes' : 'No'}.`,
      recommendedSolution: 'Implement Organization schema with `sameAs` entity links pointing to your official social profiles, Crunchbase, Wikipedia, or directory listings.',
      suggestedImplementation: `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Your Brand Name",\n  "url": "${rootPage.url}",\n  "sameAs": [\n    "https://linkedin.com/company/yourbrand",\n    "https://twitter.com/yourbrand"\n  ]\n}\n</script>`,
      verificationMethod: 'Run Google Rich Results test and verify Organization entity graph.',
      rootCauseGroup: 'Structured Data & Entities',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 4. Structured Information (Tables, Key Takeaway Lists)
  const bodyHtmlSnippet = (rootPage.cleanBodyText || '').toLowerCase();
  const hasLists = /•|\d+\.|\bkey takeaways\b|\bfeatures\b|\bsummary\b/i.test(bodyHtmlSnippet);
  const hasTables = pages.some((p) => (p.htmlSize || 0) > 0 && /<table/i.test(p.cleanBodyText || ''));

  if (!hasLists) {
    geoScore -= 10;
    issues.push({
      title: 'Missing Structured Information Blocks (Key Takeaways / Bullet Summaries)',
      description: 'Generative search engines parse structured elements (comparison tables, summary callouts, bulleted key takeaways) with the highest retrieval weights during RAG synthesis.',
      affectedUrl: rootPage.url,
      category: 'GEO',
      severity: 'Low',
      impact: 'Medium',
      confidence: 'Medium',
      evidence: 'No summary callout boxes, bulleted key takeaways, or comparison tables detected.',
      recommendedSolution: 'Add "Key Takeaways" or "Executive Summary" highlight boxes at the beginning of informational articles and service descriptions.',
      suggestedImplementation: `<div class="key-takeaways" style="border-left: 4px solid #10b981; padding: 1rem; background: #f0fdf4;">\n  <h4>Key Takeaways</h4>\n  <ul>\n    <li>Immediate productivity boost of 3x</li>\n    <li>Built-in compliance and security controls</li>\n  </ul>\n</div>`,
      verificationMethod: 'Confirm presence of structured executive summary containers in HTML.',
      rootCauseGroup: 'Content Structure & Semantics',
      implementationEffort: 'Low',
      affectedPagesCount: 1,
    });
  }

  // 5. Content Freshness & Temporal Signals
  const currentYear = new Date().getFullYear();
  const hasCurrentYearMention = combinedText.includes(String(currentYear));

  if (!hasCurrentYearMention) {
    geoScore -= 8;
    issues.push({
      title: `Content Freshness: Missing Current Year (${currentYear}) Mentions`,
      description: `Generative models often query for up-to-date solutions (e.g. "best tools in ${currentYear}"). Websites with outdated dates or missing copyright years are deprioritized in temporal queries.`,
      affectedUrl: rootPage.url,
      category: 'GEO',
      severity: 'Low',
      impact: 'Medium',
      confidence: 'High',
      evidence: `Did not detect mentions of ${currentYear} in page body text or copyright notices.`,
      recommendedSolution: `Update footer copyright notices and ensure time-sensitive guides reflect current ${currentYear} best practices.`,
      suggestedImplementation: `<footer>© ${currentYear} Your Company. All rights reserved. Last updated: ${new Date().toISOString().split('T')[0]}</footer>`,
      verificationMethod: 'Inspect footer and article dates for current year timestamp.',
      rootCauseGroup: 'Content Freshness & Maintenance',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 6. Brand Consistency Check
  const rootTitle = rootPage.title || '';
  const brandCandidate = rootTitle.includes('|') ? rootTitle.split('|').pop().trim() : (rootTitle.includes('-') ? rootTitle.split('-').pop().trim() : '');
  if (brandCandidate && brandCandidate.length > 2) {
    const pagesMissingBrand = pages.filter((p) => p.title && !p.title.includes(brandCandidate));
    if (pagesMissingBrand.length > 2) {
      issues.push({
        title: 'Inconsistent Brand Entity Naming Across Page Titles',
        description: `Multiple pages lack consistent brand naming ("${brandCandidate}") in their <title> tags. Consistent entity labeling is essential for generative LLMs to recognize your brand footprint.`,
        affectedUrl: rootPage.url,
        category: 'GEO',
        severity: 'Low',
        impact: 'Low',
        confidence: 'Medium',
        evidence: `${pagesMissingBrand.length} page(s) missing brand suffix "${brandCandidate}".`,
        recommendedSolution: `Standardize title formatting to consistently append "| ${brandCandidate}" to all page titles.`,
        suggestedImplementation: `<title>Specific Page Topic | ${brandCandidate}</title>`,
        verificationMethod: 'Review page title audit list for consistent brand naming.',
        rootCauseGroup: 'On-Page SEO & Metadata',
        implementationEffort: 'Low',
        affectedPagesCount: pagesMissingBrand.length,
      });
    }
  }

  geoScore = Math.max(30, Math.min(100, Math.round(geoScore)));

  return {
    score: geoScore,
    disclaimer: 'The platform evaluates observable content structure, semantic indicators, and entity clarity. It does not promise guaranteed AI search citations, rankings, or model inclusions.',
    stats: {
      statsCount,
      totalExternalLinks,
      hasAboutLink,
      hasContactLink,
      hasOrgSchema,
      hasCurrentYearMention,
    },
    issues,
  };
}

module.exports = {
  analyzeGeo,
};

