require('dotenv').config();
const express = require('express');
const auditRoutes = require('./routes/auditRoutes');

const app = express();

app.use(express.json({ limit: '10mb' }));

// Permissive CORS for standalone React frontend
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Business-Id');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

// Permissive context middleware matching the platform's auditAuthMiddleware
function auditContextMiddleware(req, res, next) {
  req.businessId = req.headers['x-business-id'] || req.body?.businessId || 'default_business';
  req.userId = 'default_owner';
  return next();
}

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'Website AI Auditor Backend API',
    timestamp: new Date().toISOString(),
  });
});

// Mount Website AI Auditor routes
app.use('/admin/audit', auditContextMiddleware, auditRoutes);
app.use('/api/admin/audit', auditContextMiddleware, auditRoutes);

if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Website AI Auditor Backend listening on port ${PORT}`);
  });
}

module.exports = app;
