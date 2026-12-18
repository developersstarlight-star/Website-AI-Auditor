const { getIssueById, updateIssueStatus, updateIssueAiFix, getAuditById } = require('./auditStorageService');
const { extractPageData } = require('./websiteAuditCrawler');

const VALID_STATUSES = [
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
];

/**
 * Validate and change status of an issue
 */
async function transitionIssueStatus(issueId, newStatus, notes = null) {
  if (!VALID_STATUSES.includes(newStatus)) {
    throw new Error(`Invalid issue status: "${newStatus}". Allowed: ${VALID_STATUSES.join(', ')}`);
  }

  const issue = getIssueById(issueId);
  if (!issue) {
    throw new Error(`Issue not found with ID: ${issueId}`);
  }

  const updated = updateIssueStatus(issueId, newStatus, notes);
  return updated;
}

/**
 * Automatically re-verify an issue by re-crawling its affected URL
 */
async function verifyIssueResolution(issueId) {
  const issue = getIssueById(issueId);
  if (!issue) {
    throw new Error(`Issue not found with ID: ${issueId}`);
  }

  const targetUrl = issue.affectedUrl;
  if (!targetUrl || !targetUrl.startsWith('http')) {
    throw new Error(`Cannot verify issue with invalid URL: ${targetUrl}`);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const startTime = Date.now();

    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BusinessAgentPlatformAuditVerifier/2.0)',
      },
    });
    const ttfb = Date.now() - startTime;
    clearTimeout(timer);

    const resHeaders = {};
    res.headers.forEach((v, k) => {
      resHeaders[k.toLowerCase()] = v;
    });

    const html = await res.text();
    const pageData = extractPageData(targetUrl, html, ttfb, resHeaders);

    let isResolved = false;
    let verificationNote = '';

    const titleLower = issue.title.toLowerCase();

    // Check specific resolution criteria based on issue title
    if (titleLower.includes('title')) {
      if (titleLower.includes('missing')) {
        isResolved = !!pageData.title && pageData.title.trim().length > 0;
        verificationNote = isResolved
          ? `Verified: Title tag is now present: "${pageData.title}" (${pageData.titleLength} chars).`
          : 'Verification failed: Title tag is still missing.';
      } else {
        isResolved = pageData.titleLength >= 25 && pageData.titleLength <= 65;
        verificationNote = isResolved
          ? `Verified: Title length is optimal: ${pageData.titleLength} chars.`
          : `Verification failed: Current title length is ${pageData.titleLength} chars.`;
      }
    } else if (titleLower.includes('meta description')) {
      isResolved = !!pageData.metaDescription && pageData.metaDescription.trim().length >= 50;
      verificationNote = isResolved
        ? `Verified: Meta description is present: "${pageData.metaDescription.slice(0, 70)}..."`
        : 'Verification failed: Meta description is still missing or too short.';
    } else if (titleLower.includes('canonical')) {
      isResolved = !!pageData.canonicalUrl;
      verificationNote = isResolved
        ? `Verified: Canonical URL found pointing to: ${pageData.canonicalUrl}`
        : 'Verification failed: Canonical tag not found.';
    } else if (titleLower.includes('h1')) {
      if (titleLower.includes('missing')) {
        isResolved = pageData.h1Count === 1;
        verificationNote = isResolved
          ? `Verified: Single <h1> tag found: "${pageData.headings.find((h) => h.tag === 'h1')?.text}"`
          : `Verification failed: Found ${pageData.h1Count} <h1> tags.`;
      } else {
        isResolved = pageData.h1Count === 1;
        verificationNote = isResolved
          ? 'Verified: Heading hierarchy cleaned up to a single <h1>.'
          : `Verification failed: Found ${pageData.h1Count} <h1> tags.`;
      }
    } else if (titleLower.includes('alt')) {
      isResolved = pageData.missingAltCount === 0;
      verificationNote = isResolved
        ? 'Verified: All images now contain descriptive alt attributes.'
        : `Verification failed: Found ${pageData.missingAltCount} image(s) still missing alt tags.`;
    } else if (titleLower.includes('structured data') || titleLower.includes('schema')) {
      isResolved = pageData.structuredDataCount > 0;
      verificationNote = isResolved
        ? `Verified: Detected ${pageData.structuredDataCount} Schema JSON-LD block(s) with types: ${pageData.schemaTypes.join(', ')}.`
        : 'Verification failed: No Schema.org JSON-LD scripts detected.';
    } else if (titleLower.includes('https') || titleLower.includes('insecure')) {
      isResolved = targetUrl.startsWith('https://');
      verificationNote = isResolved
        ? 'Verified: Secure HTTPS protocol verified.'
        : 'Verification failed: Still using insecure HTTP.';
    } else if (titleLower.includes('render-blocking')) {
      isResolved = pageData.renderBlockingScripts === 0;
      verificationNote = isResolved
        ? 'Verified: No synchronous render-blocking scripts in <head>.'
        : `Verification failed: Still found ${pageData.renderBlockingScripts} render-blocking script(s).`;
    } else {
      // General check: if HTTP 200 and page renders with valid content
      isResolved = res.status === 200 && pageData.wordCount > 100;
      verificationNote = isResolved
        ? `Verified: Page is healthy with HTTP 200 and valid semantic content.`
        : `Verification check: HTTP ${res.status}.`;
    }

    const newStatus = isResolved ? 'Verified' : 'Failed';
    const updated = updateIssueStatus(issueId, newStatus, verificationNote);

    return {
      issue: updated,
      isResolved,
      verificationNote,
      testedAt: new Date().toISOString(),
    };
  } catch (err) {
    const updated = updateIssueStatus(issueId, 'Failed', `Verification error: ${err.message}`);
    return {
      issue: updated,
      isResolved: false,
      verificationNote: `Re-verification connection error: ${err.message}`,
      testedAt: new Date().toISOString(),
    };
  }
}

module.exports = {
  VALID_STATUSES,
  transitionIssueStatus,
  verifyIssueResolution,
};

