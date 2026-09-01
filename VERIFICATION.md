# SAAM Architect Project OS — Final Verification Report

**Date:** 2026-09-01
**Build status:** PASSED — full-stack app connected end-to-end, all automated checks green. Deep security/validation hardening pass completed and re-verified on a clean seeded database.

## 1. Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 22 + Express 4 + better-sqlite3 (synchronous, zero external services) |
| Frontend | Vite 5 (dev) → static `dist/` (prod), vanilla JS modules |
| Auth | bcrypt password hashes + opaque Bearer session tokens (12h TTL) |
| Storage | SQLite (WAL mode, FK enforced), local disk uploads, AES-256-GCM encrypted AI keys |
| Deployment | Single process: backend serves both `/api` and built frontend on one port |

## 2. Test Results

### Backend unit/integration suite — `npm test` (backend)
- **35 / 35 passing** (`node --test`), covering: health, login (valid/invalid), auth-required routes, RBAC (client cannot manage team, client can view projects), project lifecycle (create → update → phases), required-field validation, all module CRUD flows against a temp DB, **plus the security/validation regression suite** (see section 6): negative-value rejection, XSS escaping in print templates, unsupported-file 400, malformed-JSON 400, login rate-limit 429, and audit-log admin-only ACL.

### Full-stack E2E smoke — `/tmp/saam_smoke.mjs` against live server
- **87 / 87 passing** covering every module end-to-end through the mandated chain:
  **User Action → Validation → Application Logic → API → Database → Response → UI Data → Audit Log**
  Re-run against the final clean seeded database after all hardening fixes — all 87 checks green.

  Auth, dashboard KPIs, projects (create + auto phases + phase update), clients, team, BOQ (summary + item add), materials (add, stock, purchase, issue, insufficient-stock rejection), labour (worker + attendance), contractors (add + payment), expenses, invoices (VAT calculation, print HTML, partial payment, over-payment rejection), tasks (create + status update), documents (multipart upload, download, analysis run), RFIs, comments, outputs, AI (provider add with masked key, graceful provider test/run), reports (8 types, generate, print HTML), global search, audit log (21 distinct actions verified present), settings + full DB backup export, notifications, payments ledger + cashflow.

### Frontend
- `npm run build` (vite) — **passes**, 6 modules transformed, `dist/` produced.
- Backend serves `dist/` + SPA fallback; verified `/`, `/index.html`, and JS asset all return 200.
- Vite dev proxy `/api → http://localhost:3001` and `allowedHosts: ['.monkeycode-ai.live']` configured for development preview.

### Live preview
- Preview URL reachable (HTTP 200 on `/` and `/api/health`).

## 3. RBAC Verification

| Check | Result |
|-------|--------|
| Owner (`admin@saamarchitect.com`) | Wildcard permissions (`permissions: null`); full access |
| Architect login | Returns explicit permission array; can view projects/team; **403** on expense create and invoice create |
| Site-supervisor/client roles | **403** on team management (verified for `site` role) |
| Audit log API | **403** for non-admin roles (architect), 200 for admin — matches admin-only Audit page in UI |
| No token / expired / logged-out token | **401** (logout invalidates session server-side) |
| Frontend | Menu items hidden via `applyNavPermissions()` using `/api/auth/me` permissions; page navigation blocked with toast for unauthorized modules |

## 4. Audit-Trail Pipeline Verification

Every mutating endpoint writes an audit entry (`logAudit`). Verified present in the audit log via E2E smoke: project.create, project.phase_update, boq.item_add, material.create / purchase / issue, contractor.create / payment, expense.create, invoice.create / payment, task.create / update, document.upload, analysis.run, construction.rfi_create, comment.create, output.create, report.generate, ai.provider_configured, client.create, labour.worker_add, auth.login/logout, user.create, settings.update, backup.create.

## 5. Notable Fixes During Verification

1. `/api/auth/me`, `/logout`, `/change-password` never ran `requireAuth` (mounted before the auth middleware) → fixed by adding `router.use(requireAuth(db))` inside the auth router.
2. Backend `npm test` script `node --test test/` failed on Node 22 (path treated as module) → changed to `node --test` auto-discovery.
3. Frontend nav items were not permission-filtered → added `applyNavPermissions()` in `app.js` (hide menu entries the logged-in user cannot access).

## 6. Security & Validation Hardening (verified live on a clean seeded DB)

| # | Finding | Fix | Live proof |
|---|---------|-----|-----------|
| 1 | Stored XSS: invoice + report print templates interpolated raw user data | `escHtml()` applied to all user fields in `printInvoiceHTML` and the report print template | `/api/invoices/:id/print` no longer contains raw `<script>`/`<img onerror>` payloads |
| 2 | No login rate limiting | `rateLimit()` middleware (in-memory buckets + periodic sweep, `setInterval(...).unref()`) on `/api/auth/login`, 15/10min keyed by `ip:email` | 15 rapid bad logins → 401…, then `429` |
| 3 | Negative qty/amounts accepted (materials purchase/issue, BOQ qty/rate, expenses, contractor payments, labour hours/advance, project area/budget) | Positive / non-negative validation returning 400 with clear messages | `qty:-100` purchase, `qty:-5 rate:-100` BOQ, `amount:-5000` expense all → 400 |
| 4 | Unsupported upload file returned 500 (unhandled Multer error) | `errorHandler` maps `LIMIT_FILE_SIZE`→413 and other `MulterError`→400 "Unsupported file type" | `.exe` upload → 400 |
| 5 | Malformed JSON leaked raw parser text | Error handler returns generic "Invalid JSON in request body." | Bad JSON body → 400 |
| 6 | `nextProjectCode` hardcoded year `P-2026-%` and default `n=6` | Dynamic current year + `n=1` | New project → `P-2026-006` (year from `new Date()`) |
| 7 | BOQ VAT parse used bare `JSON.parse` | Try/catch fallback to 0 | Invalid VAT JSON → treated as 0 |
| 8 | `invoiceStatus` dead-code ternary (`is Sent ? Sent : Sent`) | Collapsed to `return inv.status || 'Sent'` | — |
| 9 | No expired-session cleanup | 30-min sweep deletes expired sessions; expired session removed on login | — |
| 10 | Audit log readable by any role with `dashboard` | GET `/api/audit` now requires `owner`/`admin` | architect → 403, admin → 200 |
| 11 | Frontend number inputs allowed negative values | `min`/`max` bounds added to all 22 number inputs (defense-in-depth; backend remains authoritative) | `node --check` passes, build passes |

New regression suite: `backend/test/validation.test.js` (11 tests) — negative purchase/issue/BOQ/expense/contractor-payment/project-budget rejection, XSS escaping in invoice + report print, unsupported-file 400, malformed-JSON 400, login rate-limit 429, audit admin-only ACL. **35/35 tests green.**

## 6. Startup

```bash
./start.sh
```
Installs deps, builds the frontend, starts backend on `PORT` (default 3001) which serves the app + API on one port.

Demo credentials: `admin@saamarchitect.com / Admin@2026`, `architect@saamarchitect.com / Architect@2026`, `engineer@saamarchitect.com / Engineer@2026`, `accounts@saamarchitect.com / Accounts@2026`, `site@saamarchitect.com / Site@2026`.

## 7. Coverage Notes

- Error states: 401 (auth), 403 (RBAC), 400 (validation + business rules such as insufficient stock / over-payment / negative quantities), 404 (missing entities), 413 (file too large), 429 (login rate limit) are exercised.
- AI provider keys are encrypted at rest and never returned to the client (verified: response contains `has_key` + masked value, no `api_key_enc`).
- Project progress is derived live from stages/documents/BOQ/phases/invoices — no hardcoded progress.
