const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const AUDITS_FILE = path.join(__dirname, '..', 'data', 'audits.json');

// Initialize storage file if not present
function initStorage() {
  const dir = path.dirname(AUDITS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(AUDITS_FILE)) {
    fs.writeFileSync(AUDITS_FILE, JSON.stringify({ audits: [], issues: [] }, null, 2), 'utf-8');
  }
}

function readStorage() {
  initStorage();
  try {
    const raw = fs.readFileSync(AUDITS_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('[AuditStorage] Error reading audits.json, returning empty structure:', err.message);
    return { audits: [], issues: [] };
  }
}

function writeStorage(data) {
  initStorage();
  const tempPath = `${AUDITS_FILE}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, AUDITS_FILE);
}

/**
 * Save a newly created or completed audit along with its issues
 */
function saveAudit(audit, issues = []) {
  const store = readStorage();
  const existingAuditIndex = store.audits.findIndex((a) => a.id === audit.id);

  if (existingAuditIndex >= 0) {
    store.audits[existingAuditIndex] = {
      ...store.audits[existingAuditIndex],
      ...audit,
      updatedAt: new Date().toISOString(),
    };
  } else {
    store.audits.unshift({
      ...audit,
      createdAt: audit.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  // Remove previous issues for this audit if updating
  store.issues = store.issues.filter((i) => i.auditId !== audit.id);

  // Add new issues
  const preparedIssues = issues.map((iss) => ({
    id: iss.id || `issue_${crypto.randomUUID()}`,
    auditId: audit.id,
    businessId: audit.businessId,
    title: iss.title,
    description: iss.description,
    affectedUrl: iss.affectedUrl || audit.url,
    category: iss.category || 'SEO', // SEO | AEO | GEO | Performance
    severity: iss.severity || 'Medium', // Critical | High | Medium | Low
    impact: iss.impact || 'Medium', // High | Medium | Low
    confidence: iss.confidence || 'High', // High | Medium | Low
    evidence: iss.evidence || '',
    recommendedSolution: iss.recommendedSolution || '',
    suggestedImplementation: iss.suggestedImplementation || '',
    verificationMethod: iss.verificationMethod || '',
    status: iss.status || 'Detected', // Detected | Analyzing | Recommendation Ready | Fix Generated | Awaiting Approval | Approved | Rejected | Implemented | Verified | Failed
    rootCauseGroup: iss.rootCauseGroup || 'General Optimization',
    implementationEffort: iss.implementationEffort || 'Medium',
    affectedPagesCount: iss.affectedPagesCount || 1,
    aiFixContent: iss.aiFixContent || null,
    notes: iss.notes || null,
    createdAt: iss.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  store.issues.push(...preparedIssues);
  writeStorage(store);

  return {
    audit: store.audits.find((a) => a.id === audit.id),
    issues: preparedIssues,
  };
}

/**
 * List all audits for a given business
 */
function getAuditsByBusiness(businessId) {
  const store = readStorage();
  const audits = store.audits
    .filter((a) => a.businessId === businessId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return audits.map((a) => {
    const issueCount = store.issues.filter((i) => i.auditId === a.id).length;
    return {
      ...a,
      issueCount,
    };
  });
}

/**
 * Retrieve a specific audit with all its issues
 */
function getAuditById(auditId, businessId = null) {
  const store = readStorage();
  const audit = store.audits.find((a) => a.id === auditId && (!businessId || a.businessId === businessId));
  if (!audit) return null;

  const issues = store.issues.filter((i) => i.auditId === auditId);
  return {
    ...audit,
    issues,
  };
}

/**
 * Update issue status
 */
function updateIssueStatus(issueId, status, notes = null) {
  const store = readStorage();
  const issue = store.issues.find((i) => i.id === issueId);
  if (!issue) return null;

  issue.status = status;
  if (notes !== null) {
    issue.notes = notes;
  }
  issue.updatedAt = new Date().toISOString();

  writeStorage(store);
  return issue;
}

/**
 * Update issue AI fix content
 */
function updateIssueAiFix(issueId, aiFixContent) {
  const store = readStorage();
  const issue = store.issues.find((i) => i.id === issueId);
  if (!issue) return null;

  issue.aiFixContent = aiFixContent;
  if (issue.status === 'Detected' || issue.status === 'Recommendation Ready') {
    issue.status = 'Fix Generated';
  }
  issue.updatedAt = new Date().toISOString();

  writeStorage(store);
  return issue;
}

/**
 * Find single issue by ID
 */
function getIssueById(issueId) {
  const store = readStorage();
  return store.issues.find((i) => i.id === issueId) || null;
}

/**
 * Delete an audit and associated issues
 */
function deleteAudit(auditId, businessId = null) {
  const store = readStorage();
  const auditIndex = store.audits.findIndex((a) => a.id === auditId && (!businessId || a.businessId === businessId));
  if (auditIndex === -1) return false;

  store.audits.splice(auditIndex, 1);
  store.issues = store.issues.filter((i) => i.auditId !== auditId);
  writeStorage(store);
  return true;
}

module.exports = {
  saveAudit,
  getAuditsByBusiness,
  getAuditById,
  updateIssueStatus,
  updateIssueAiFix,
  getIssueById,
  deleteAudit,
};

