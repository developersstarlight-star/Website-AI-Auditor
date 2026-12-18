# Website AI Auditor

Standalone Node.js + React application for multi-engine website auditing (**SEO**, **AEO**, **GEO**, **Performance**), **AI Fix Generation**, **Issue Verification**, **Industry Benchmarks**, and **40-Keyword Intelligence**.

## Structure

- `backend/` — Express 5 API server (`index.js`), audit routes (`routes/auditRoutes.js`), crawler, analyzers, AI recommendation engine, and keyword intelligence services.
- `frontend/` — React 19 + Vite + Tailwind CSS v4 frontend (`src/components/admin/WebsiteAuditView.jsx`).

## Getting Started

### 1. Backend
```bash
cd backend
npm install
npm start
```
Runs on `http://localhost:5000` (configured via `backend/.env`).

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Runs on `http://localhost:5173` and proxies `/api/*` to `http://localhost:5000`.
