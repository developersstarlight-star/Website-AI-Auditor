const express = require('express');
const { z } = require('zod');
const { runWebsiteAudit } = require('../services/websiteAuditOrchestrator');
const {
  getAuditsByBusiness,
  getAuditById,
  saveAudit,
  deleteAudit,
} = require('../services/auditStorageService');
const { transitionIssueStatus, verifyIssueResolution } = require('../services/unifiedIssueService');
const { generateAiFixForIssue } = require('../services/aiRecommendationEngine');
const {
  getWhatGoodLooksLike,
  generateAutomaticKeywordIntelligence,
  inferWebsiteProfile,
  generate40KeywordOpportunities,
  fetchGoogleAdsPlannerAndGscData,
  INDUSTRY_BENCHMARKS,
} = require('../services/keywordIntelligenceService');

const router = express.Router();

const auditStartSchema = z.object({
  url: z.string().trim().min(1, 'Please enter a website URL'),
  maxPages: z.coerce.number().min(1).max(250).default(100),
});

function formatAuditError(err) {
  if (err instanceof z.ZodError || err?.name === 'ZodError') {
    const issues = err.issues || err.errors || [];
    if (issues.length > 0) {
      return issues.map((i) => i.message).join('; ');
    }
    return 'Invalid parameters provided';
  }
  return err.message || 'Failed to complete website audit';
}

const statusUpdateSchema = z.object({
  status: z.enum([
    'Detected',
    'Analyzing',
    'Recommendation Ready',
    'Fix Generated',
    'Awaiting Approval',
    'Approved',
    'Rejected',
    'Implemented',
    'Verified',
    'Failed',
  ]),
  notes: z.string().optional().nullable(),
});

/**
 * POST /admin/audit/start
 * Initiate website crawl and full multi-module audit (SEO, AEO, GEO, Performance)
 */
router.post('/start', async (req, res) => {
  try {
    let rawUrl = (req.body?.url || '').trim();
    if (rawUrl && !rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      if (rawUrl.startsWith('localhost') || rawUrl.startsWith('127.0.0.1')) {
        rawUrl = `http://${rawUrl}`;
      } else {
        rawUrl = `https://${rawUrl}`;
      }
    }

    const validated = auditStartSchema.parse({
      ...req.body,
      url: rawUrl,
    });

    const businessId = req.businessId || 'default_business';

    console.log(`[AuditRoutes] Starting audit on ${validated.url} for business ${businessId} (maxPages: ${validated.maxPages})`);
    const result = await runWebsiteAudit({
      url: validated.url,
      maxPages: validated.maxPages,
      businessId,
    });

    res.status(201).json({
      success: true,
      message: 'Website audit completed successfully',
      data: result,
    });
  } catch (err) {
    console.error('[AuditRoutes Error]:', err);
    res.status(400).json({ error: formatAuditError(err) });
  }
});

/**
 * GET /admin/audit/list
 * List historical audit runs for the authenticated business
 */
router.get('/list', async (req, res) => {
  try {
    const businessId = req.businessId || 'default_business';
    const audits = getAuditsByBusiness(businessId);
    res.json({ audits });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /admin/audit/keywords/generate
 * Automatically generate 40 keyword opportunities & Google Ads data based on inferred or custom profile
 */
router.post('/keywords/generate', async (req, res) => {
  try {
    const { url, hostname, pagesData, customProfile } = req.body || {};

    let profile = inferWebsiteProfile({
      url,
      hostname,
      pagesData: pagesData || [],
    });

    if (customProfile) {
      profile = {
        ...profile,
        websiteDescription: customProfile.websiteDescription || profile.websiteDescription,
        audience: customProfile.audience || profile.audience,
        country: customProfile.country || profile.country,
        language: customProfile.language || profile.language,
        primaryGoal: customProfile.primaryGoal || profile.primaryGoal,
      };
    }

    const keywordOpportunities = await generate40KeywordOpportunities(profile);
    const googleAdsData = await fetchGoogleAdsPlannerAndGscData({
      keywords: keywordOpportunities,
      profile,
    });

    const result = {
      hostname: profile.hostname,
      url: profile.url,
      inferredProfile: profile,
      keywordOpportunities,
      googleAdsData,
      generatedAt: new Date().toISOString(),
      summary: `Automated SEO research completed for ${profile.hostname}. 40 keyword opportunities mapped across awareness, consideration, and decision funnel stages.`,
    };

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error('[AuditRoutes Keywords Error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate keywords' });
  }
});

/**
 * GET /admin/audit/benchmarks
 * Return "what good looks like" benchmarks across industries, optionally compared against an audit
 */
router.get('/benchmarks', async (req, res) => {
  try {
    const { industry, auditId } = req.query;
    let auditData = null;
    if (auditId) {
      auditData = getAuditById(auditId);
    }
    const benchmark = getWhatGoodLooksLike(industry || 'saas', auditData);
    res.json({
      success: true,
      benchmark,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /admin/audit/:auditId
 * Get full details of a specific audit
 */
router.get('/:auditId', async (req, res) => {
  try {
    const businessId = req.businessId || null;
    let audit = getAuditById(req.params.auditId, businessId);
    if (!audit) {
      return res.status(404).json({ error: 'Audit not found' });
    }

    // Auto-generate 40 keyword opportunities if not already present on historical audit
    if (!audit.keywordIntelligence) {
      try {
        const kwData = await generateAutomaticKeywordIntelligence({
          url: audit.url,
          hostname: audit.hostname,
          pagesData: audit.pagesData || [],
        });
        audit.keywordIntelligence = kwData;
        saveAudit(audit, audit.issues || []);
      } catch (err) {
        console.warn('[AuditRoutes] Auto keyword generation error:', err.message);
      }
    }

    res.json({ audit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /admin/audit/issues/:issueId/status
 * Transition status of an issue (e.g. Detected -> Approved -> Implemented -> Verified)
 */
router.patch('/issues/:issueId/status', async (req, res) => {
  try {
    const { status, notes } = statusUpdateSchema.parse(req.body);
    const updated = await transitionIssueStatus(req.params.issueId, status, notes);
    res.json({
      success: true,
      issue: updated,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * POST /admin/audit/issues/:issueId/generate-fix
 * Ask AI Recommendation Engine to generate bespoke fix code/content for an issue
 */
router.post('/issues/:issueId/generate-fix', async (req, res) => {
  try {
    const result = await generateAiFixForIssue(req.params.issueId);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /admin/audit/issues/:issueId/verify
 * Automatically re-crawl affected URL and test if issue is resolved
 */
router.post('/issues/:issueId/verify', async (req, res) => {
  try {
    const result = await verifyIssueResolution(req.params.issueId);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /admin/audit/:auditId
 * Delete an audit run
 */
router.delete('/:auditId', async (req, res) => {
  try {
    const businessId = req.businessId || null;
    const success = deleteAudit(req.params.auditId, businessId);
    if (!success) {
      return res.status(404).json({ error: 'Audit not found' });
    }
    res.json({ success: true, message: 'Audit deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

