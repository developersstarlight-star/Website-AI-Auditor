const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

function getHeaders(extra = {}) {
  return {
    'X-Business-Id': localStorage.getItem('auditor_business_id') || 'default_business',
    ...extra,
  };
}

export async function parseApiResponse(res, defaultError = 'Request failed') {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    let data;
    try {
      data = await res.json();
    } catch (_) {
      throw new Error(`Invalid JSON response from server (${res.status})`);
    }
    if (!res.ok) {
      throw new Error(data.error || data.message || defaultError);
    }
    return data;
  }

  const text = await res.text();
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error('API route not found (404). Make sure the Website AI Auditor backend is running.');
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error('Backend service is temporarily unavailable. Please retry in a few seconds.');
    }
    throw new Error(text.slice(0, 140) || `Server returned ${res.status}`);
  }

  try {
    return JSON.parse(text);
  } catch (_) {
    return text;
  }
}

export async function startWebsiteAudit(url, maxPages = 100) {
  const res = await fetch(`${API_BASE}/admin/audit/start`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ url, maxPages }),
  });
  return parseApiResponse(res, 'Failed to run website audit');
}

export async function fetchWebsiteAudits() {
  const res = await fetch(`${API_BASE}/admin/audit/list`, {
    headers: getHeaders(),
  });
  return parseApiResponse(res, 'Failed to fetch audits list');
}

export async function fetchWebsiteAuditDetails(auditId) {
  const res = await fetch(`${API_BASE}/admin/audit/${auditId}`, {
    headers: getHeaders(),
  });
  return parseApiResponse(res, 'Failed to fetch audit details');
}

export async function updateAuditIssueStatus(issueId, status, notes = null) {
  const res = await fetch(`${API_BASE}/admin/audit/issues/${issueId}/status`, {
    method: 'PATCH',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, notes }),
  });
  return parseApiResponse(res, 'Failed to update issue status');
}

export async function generateAuditIssueFix(issueId) {
  const res = await fetch(`${API_BASE}/admin/audit/issues/${issueId}/generate-fix`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseApiResponse(res, 'Failed to generate AI fix');
}

export async function verifyAuditIssue(issueId) {
  const res = await fetch(`${API_BASE}/admin/audit/issues/${issueId}/verify`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseApiResponse(res, 'Failed to re-verify issue');
}

export async function deleteWebsiteAudit(auditId) {
  const res = await fetch(`${API_BASE}/admin/audit/${auditId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  return parseApiResponse(res, 'Failed to delete audit');
}

export async function generateWebsiteKeywordIntelligence(payload) {
  const res = await fetch(`${API_BASE}/admin/audit/keywords/generate`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseApiResponse(res, 'Failed to generate keyword intelligence');
}

export async function fetchIndustryBenchmarks(industry = 'saas', auditId = null) {
  const params = new URLSearchParams();
  if (industry) params.set('industry', industry);
  if (auditId) params.set('auditId', auditId);
  const res = await fetch(`${API_BASE}/admin/audit/benchmarks?${params.toString()}`, {
    headers: getHeaders(),
  });
  return parseApiResponse(res, 'Failed to fetch industry benchmarks');
}
