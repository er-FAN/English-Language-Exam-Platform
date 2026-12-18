# Phase 0 — API Surface Specification

All request/response bodies are validated strictly with **shared Zod schemas** (`packages/contracts`). OpenAPI 3.1 specs are auto-generated from those schemas. Every mutating endpoint enforces `Idempotency-Key` or CSRF double-submit protection as applicable.

## 1. Exam API (`exam-api` — `https://exam.domain/exam/v1/*`)
Least-privilege student surface. Role: `role_exam_api` + RLS active on every transaction.

| Method | Path | Auth | Rate Limit | Idempotent | Notes |
|---|---|---|---|---|---|
| `POST` | `/auth/register` | Public | 5/min/IP | No | Optional email/phone signup + Argon2id hash |
| `POST` | `/auth/login` | Public | 10/min/IP+email | No | Sets `HttpOnly; Secure; SameSite=Strict` cookie |
| `POST` | `/auth/logout` | Session | 20/min | Yes | Revokes Redis session |
| `POST` | `/links/exchange` | Link Token | 10/min/IP + 5 fails lockout | No | Exchanges 256-bit personal token + PIN/birth-year; binds device hash |
| `GET` | `/attempts/:id/precheck` | Session/Link | 20/min | Yes | Browser compat metadata, policy notice, bundle SHA-256 |
| `GET` | `/attempts/:id/bundle` | Session/Link | 5/min/attempt | Yes | Brotli, HMAC-signed, **key-free** exam bundle (300 KB–2 MB) |
| `POST` | `/attempts/:id/start` | Session/Link | 5/min/attempt | Yes | Fixes server-authoritative `started_at` & `deadline_at` |
| `POST` | `/attempts/:id/sync` | Session/Link | 10/min/attempt | Yes (`seq` + key) | **Combined** autosave delta (<5 KB) + telemetry batch + heartbeat |
| `POST` | `/attempts/:id/audio-play` | Session/Link | 20/min/attempt | No | Logs listening audio play count server-side |
| `POST` | `/attempts/:id/submit` | Session/Link | 5/min/attempt | Yes (`idempotencyKey`) | Enqueues `attempt.finalize` (202 Accepted); enforces grace period |
| `GET` | `/student/results` | Session | 30/min | Yes | Keyset-paginated past attempts (respects `results_policy`) |
| `GET` | `/student/results/:attemptId` | Session | 30/min | Yes | Score + skill breakdown; explanations only if permitted |
| `POST` | `/student/classes/join` | Session | 10/min | Yes | Join via code or create membership request |
| `GET` | `/student/notifications` | Session | 30/min | Yes | Assigned exams, results ready, integrity decisions |

## 2. Telemetry Ingest (`telemetry-ingest` — `https://exam.domain/ingest/v1/*`)
Write-only edge endpoint designed for zero DB dependencies and a future drop-in Rust rewrite.

| Method | Path | Auth | Rate Limit | Notes |
|---|---|---|---|---|
| `POST` | `/events` | Short-lived ingest JWT | 30/min/attempt | Validates compact Zod-lite envelope, `XADD stream:telemetry`, returns `202` in <5 ms |
| `POST` | `/beacon` | Short-lived ingest JWT | 10/min/attempt | Target for `navigator.sendBeacon` on `pagehide` / `unload` |
| `GET` | `/health` | Internal only | — | Checks Redis Stream writability only |

## 3. Admin API (`admin-api` — `https://admin.domain/admin/v1/*`)
Separate subdomain. **Mandatory 2FA (TOTP or Passkey)** before issuing elevated session. Every write logs to hash-chained `audit_logs`.

| Domain | Method & Path | RBAC Roles | Notes |
|---|---|---|---|
| Auth/MFA | `POST /auth/login`, `POST /auth/mfa/verify`, `POST /auth/passkey/verify` | All staff | Step-up 2FA required |
| Students | `GET/POST /students`, `PATCH /students/:id`, `POST /students/import`, `POST /students/merge` | `admin`, `super_admin` | CSV/XLSX bulk import, duplicate merge |
| Classes | `GET/POST /classes`, `POST /classes/:id/requests/:reqId/decide`, `GET /classes/:id/export` | `admin`, `super_admin` | Join code management, approve/reject |
| Question Bank | `GET/POST /questions`, `PATCH /questions/:id`, `POST /questions/:id/versions`, `POST /questions/import` | `author`, `admin`, `super_admin` | Keyset filter, JSON/CSV/QTI-lite, duplicate check |
| Media | `POST /media/upload` | `author`, `admin`, `super_admin` | Magic-byte check, size cap, malware-scan hook, MinIO put |
| Exams | `GET/POST /exams`, `POST /exams/:id/blueprints/preview`, `POST /exams/:id/publish` | `admin`, `super_admin` | Variant A/B/C generation, repetition rule preview |
| Assignments | `POST /exams/:id/assignments`, `POST /assignments/:id/links/generate`, `POST /links/:id/revoke` | `admin`, `super_admin` | Returns raw tokens ONCE; stores SHA-256 hash only |
| Grading | `GET /grading/queue`, `POST /grading/responses/:id/score`, `POST /grading/responses/:id/override` | `grader`, `admin`, `super_admin` | Rubric scoring, double-marking, mandatory override reason |
| Integrity | `GET /integrity/cases`, `GET /integrity/attempts/:id/timeline`, `POST /integrity/cases/:id/decide` | `proctor`, `admin`, `super_admin` | Explainable risk breakdown, similarity view, audit-logged decision |
| Analytics | `GET /analytics/items`, `GET /analytics/questions/:id/usage`, `GET /analytics/students/:id`, `POST /reports/export` | `admin`, `grader`, `super_admin` | Reads aggregated tables (read-replica ready) |
| AI Agents | `GET/PATCH /ai/config`, `POST /ai/jobs/draft-question`, `POST /ai/jobs/grade-suggest`, `POST /ai/jobs/case-summary` | `admin`, `super_admin`, `grader` | Advisory only; PII stripped; prompt-injection guarded |
| Audit | `GET /audit/logs`, `POST /audit/verify-chain` | `super_admin` | Append-only hash-chain verification |
