const crypto = require('crypto');
const { crawlWebsite } = require('./websiteAuditCrawler');
const { analyzePerformance } = require('./auditAnalyzers/performanceAnalyzer');
const { analyzeSeo } = require('./auditAnalyzers/seoAnalyzer');
const { analyzeAeo } = require('./auditAnalyzers/aeoAnalyzer');
const { analyzeGeo } = require('./auditAnalyzers/geoAnalyzer');
const { saveAudit, getAuditById } = require('./auditStorageService');
const { orchestrateRecommendations } = require('./aiRecommendationEngine');
const {
  getWhatGoodLooksLike,
  generateAutomaticKeywordIntelligence,
} = require('./keywordIntelligenceService');

/**
 * Run a full multi-module audit on a website URL
 */
async function runWebsiteAudit({ url, maxPages = 100, businessId = 'default_biz' }, onProgress = null) {
  const auditId = `audit_${crypto.randomUUID()}`;
  if (onProgress) onProgress('start', `Initiating crawl on ${url}...`);

  // 1. Crawl Website
  const crawlResult = await crawlWebsite(url, { maxPages }, (stage, msg) => {
    if (onProgress) onProgress(stage, msg);
  });

  // 2. Run Performance Analysis (5.4)
  if (onProgress) onProgress('analyzing_perf', 'Evaluating Lighthouse & Core Web Vitals...');
  const perfResult = await analyzePerformance(crawlResult);

  // 3. Run SEO Analysis (5.5)
  if (onProgress) onProgress('analyzing_seo', 'Running Technical & On-Page SEO audit...');
  const seoResult = analyzeSeo(crawlResult);

  // 4. Run AEO Analysis (5.6)
  if (onProgress) onProgress('analyzing_aeo', 'Evaluating Answer Engine Optimization (AEO)...');
  const aeoResult = analyzeAeo(crawlResult);

  // 5. Run GEO Analysis (5.7)
  if (onProgress) onProgress('analyzing_geo', 'Assessing Generative Engine Optimization (GEO)...');
  const geoResult = analyzeGeo(crawlResult);

  // 6. Aggregate Unified Issues (5.8)
  const allIssues = [
    ...perfResult.issues,
    ...seoResult.issues,
    ...aeoResult.issues,
    ...geoResult.issues,
  ].map((iss) => ({
    ...iss,
    auditId,
    businessId,
  }));

  // Calculate Overall Composite Score (weighted average)
  // SEO 30%, Performance 30%, AEO 20%, GEO 20%
  const overallScore = Math.round(
    seoResult.score * 0.3 +
    perfResult.scores.performance * 0.3 +
    aeoResult.score * 0.2 +
    geoResult.score * 0.2
  );

  const initialAuditRecord = {
    id: auditId,
    businessId,
    url: crawlResult.rootUrl,
    hostname: crawlResult.hostname,
    status: 'completed',
    maxPages,
    crawledPages: crawlResult.totalPagesCrawled,
    overallScore,
    seoScore: seoResult.score,
    perfScore: perfResult.scores.performance,
    aeoScore: aeoResult.score,
    geoScore: geoResult.score,
    coreWebVitals: perfResult.coreWebVitals,
    lighthouseScores: perfResult.scores,
    seoStats: seoResult.stats,
    aeoStats: aeoResult.stats,
    geoStats: geoResult.stats,
    robots: crawlResult.robots,
    sitemaps: crawlResult.sitemaps,
    pagesData: crawlResult.pages.map((p) => ({
      url: p.url,
      title: p.title,
      metaDescription: p.metaDescription || p.ogDescription || '',
      headings: (p.headings || []).filter((h) => ['h1', 'h2', 'h3'].includes(h.tag)).slice(0, 15),
      schemaTypes: p.schemaTypes || [],
      contentExcerpt: p.cleanBodyText || '',
      statusCode: p.statusCode,
      wordCount: p.wordCount,
      isBroken: p.isBroken,
      duplicateOf: p.duplicateOf,
      missingAltCount: p.missingAltCount,
      structuredDataCount: p.structuredDataCount,
    })),
    brokenLinks: crawlResult.brokenLinks,
    whatGoodLooksLike: getWhatGoodLooksLike(null, {
      hostname: crawlResult.hostname,
      url: crawlResult.rootUrl,
      overallScore,
      perfScore: perfResult.scores.performance,
      seoScore: seoResult.score,
      aeoScore: aeoResult.score,
      geoScore: geoResult.score,
      coreWebVitals: perfResult.coreWebVitals,
      pagesData: crawlResult.pages,
    }),
  };

  // 7. AI Recommendation Engine Orchestration (5.9)
  if (onProgress) onProgress('ai_orchestrating', 'Orchestrating root causes and AI action plan...');
  const aiInsights = await orchestrateRecommendations(initialAuditRecord, allIssues);

  initialAuditRecord.aiOverview = aiInsights.aiSummary;
  initialAuditRecord.rootCauseGroups = aiInsights.rootCauseGroups;
  initialAuditRecord.actionPlan = aiInsights.actionPlan;

  // 8. Automated AI Keyword Research & Google Ads Intelligence
  if (onProgress) onProgress('analyzing_keywords', 'Automatically analyzing niche, audience & generating 40 keyword opportunities...');
  try {
    initialAuditRecord.keywordIntelligence = await generateAutomaticKeywordIntelligence({
      url: crawlResult.rootUrl,
      hostname: crawlResult.hostname,
      pages: crawlResult.pages,
    });
  } catch (kwErr) {
    console.warn('[WebsiteAuditOrchestrator] Keyword intelligence error (non-fatal):', kwErr.message);
  }

  // 9. Persist to storage
  const saved = saveAudit(initialAuditRecord, aiInsights.prioritizedIssues);

  if (onProgress) onProgress('done', 'Audit completed successfully!');

  return {
    audit: saved.audit,
    issues: saved.issues,
    aiInsights,
  };
}

module.exports = {
  runWebsiteAudit,
};

