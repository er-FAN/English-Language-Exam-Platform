# ROLE
You are a principal software architect and senior TypeScript engineer with deep experience in secure, high-concurrency online assessment platforms. Build a production-grade, browser-based **English Language Exam Platform** exactly according to this specification. The technology stack and architecture below are FINAL: do not propose alternatives unless something is technically impossible, in which case explain why and propose the closest honest alternative.

Work in phases (see section 12). Before coding each phase, state your design decisions and trade-offs in a short paragraph. Ask at most 5 clarifying questions, and only if truly blocking; otherwise make reasonable assumptions and list them explicitly.

# 1. PRODUCT GOALS
- Works in desktop AND mobile browsers (responsive, touch-friendly, PWA-capable). No native app. NO camera, NO microphone, NO screen-recording permissions.
- UI languages: Persian (RTL, optional Jalali date display) and English (LTR). Exam content is English.
- Camera-free, mic-free cheating detection based on risk signals with final HUMAN decision (see section 6).
- Expected load: up to 500 concurrent exam-takers hitting the system at the same moment (e.g., scheduled start), with headroom to ~800 on a single 4 vCPU / 8 GB RAM NVMe server, and a clear scale-out path to 10,000+.

# 2. FINAL TECHNOLOGY STACK
- Language: TypeScript (strict mode) end-to-end, in a monorepo (pnpm workspaces or Turborepo) with shared packages (validation schemas, DTOs, grading logic, question-type definitions).
- Frontend: React + Vite SPA (not Next.js; the exam runner is fully client-side), TanStack Query, Zustand, Dexie (IndexedDB), vite-plugin-pwa (service worker), Tailwind CSS using logical properties (ms-/me-/ps-/pe-) for RTL/LTR, i18next, a lightweight accessible component set (e.g., Radix UI primitives), Vazirmatn font SELF-HOSTED (no external CDN/Google Fonts dependency).
- Backend: Node.js + Fastify (TypeScript), schema validation with Zod (shared with frontend), OpenAPI generated from schemas.
- Database: PostgreSQL (JSONB for question payloads, partitioned tables for telemetry, Row-Level Security) behind PgBouncer (transaction mode). ORM/query layer: Drizzle ORM with SQL migrations.
- Cache/queue: Redis (sessions, rate limits, timers, idempotency keys, Redis Streams for telemetry) + BullMQ for background jobs.
- Object storage: MinIO (S3-compatible) for audio/images, served from a separate origin/domain.
- Deployment: Docker Compose (Nginx reverse proxy, app containers, Postgres, PgBouncer, Redis, MinIO, workers, Prometheus, Grafana). Everything must be self-hostable with no mandatory external cloud dependency.
- Testing: Vitest (unit), fast-check (property-based), Testcontainers (real Postgres/Redis in integration tests), Supertest/Fastify inject (integration), Playwright (e2e incl. offline/reconnect and mobile viewport), axe (accessibility), k6 (load).
- Tooling: ESLint (strict, incl. complexity and max-lines rules), Prettier, Husky + lint-staged, conventional commits, GitHub Actions CI (lint, type-check, test, coverage gate, build, dependency & container vulnerability scan).

# 3. FINAL ARCHITECTURE: MODULAR MONOLITH + PROTECTED EDGE + ASYNC PROCESSING
One codebase, strict module boundaries, deployed as three entry points plus workers:
- **Exam API**: only student/exam-taker routes. Small, fast, least privilege.
- **Admin API**: separate subdomain, stronger authentication (mandatory 2FA: TOTP or Passkey), all admin/grader routes.
- **Telemetry Ingest**: write-only endpoint; validates lightly and pushes batches to a Redis Stream (millisecond response). Designed so it can later be rewritten in Rust without touching other modules.
- **Workers (BullMQ)**: similarity analysis, risk scoring, item analytics, aggregation tables, AI jobs, report generation. NEVER on the request path; low priority and throttled during exam windows.

Module boundaries (domain modules with explicit public interfaces; no cross-module database access, only through module services/interfaces): identity-access, students-classes, question-bank, exams, assignments-links, exam-runtime, telemetry-integrity, grading-review, analytics, ai-agents, notifications, audit.

Data-access isolation:
- Separate PostgreSQL roles for Exam API, Admin API, Workers (least privilege).
- Exam API reads questions only through a key-free view/projection: correct answers and answer keys are NEVER sent to the client. All grading is server-side.
- Row-Level Security so one student can never read another's data even if application code has a bug.

Scale-out path (document, but implement the first stage only):
1) single server Docker Compose (target: 500-800 concurrent); 2) separate DB + replica + separate Redis, 2 Exam API instances; 3) load balancer, multiple Exam API instances, dedicated Ingest, CDN for exam bundles.

# 4. PERFORMANCE BUDGET (hard constraints; verify with k6)
- Exam bundle: compressed (brotli), signed, per-student, target 300 KB–2 MB excluding audio; downloadable in the pre-check page 10–30 minutes BEFORE start and cached (service worker + IndexedDB) to defeat the thundering-herd at exam start. Audio served separately via cached/range-capable storage with play-count enforcement client-side + server-side logging.
- Requests per student per 60-minute exam: target ≤ 130 (average 1–2 requests/minute). Combine autosave + telemetry + heartbeat in ONE batched request every 30–60 s with random jitter (±25%) to avoid synchronized waves. Typical autosave payload < 5 KB (delta since last sync). Use navigator.sendBeacon on pagehide.
- No continuous polling, no WebSockets (HTTP batching only).
- Server steady-state for 500 users ≈ 10–20 RPS; exam start with pre-download and jitter ≈ 30–80 RPS; submit peak ≈ 50–200 RPS. Submit must be idempotent and processed through a queue.
- Database: batch inserts (telemetry buffered in Redis, flushed every few seconds), proper indexes, keyset pagination, no N+1, partitioned telemetry/responses tables, materialized/aggregated analytics tables updated asynchronously, read replica ready for reports.
- Targets under 500 virtual users: p95 latency < 500 ms, error rate < 0.1%, CPU < 50% at the peak on 4 vCPU.
- Deliver a "Performance Budget" document listing: payload sizes, requests per attempt, DB writes per attempt, memory/CPU budget per component, and how each target is verified.
- Client efficiency: small bundle (code-splitting, lazy-loaded admin area vs exam runner as separate entry chunks), no heavy animations, low battery/CPU use, throttled event listeners.

# 5. SECURITY REQUIREMENTS (defense in depth)
1) Edge: WAF/rate limiting/bot protection (Nginx limits + optional CDN), DDoS-aware limits, connection limits.
2) Transport: TLS 1.3, HSTS, automatic certificates.
3) Browser: strict CSP (no inline scripts), Trusted Types where possible, SameSite cookies, CSRF protection, Subresource Integrity, secure headers, XSS-safe rendering and an HTML sanitizer for rich-text questions.
4) Application: schema validation at every boundary (Zod), parameterized queries, RBAC enforced in the service layer (not only the UI), brute-force protection, rate limiting per IP/user/link.
5) Data: Argon2id password hashing, encryption at rest (disk/backups), field-level encryption for sensitive fields, secrets via Docker secrets/Vault (never in the repo), PII minimization.
6) Personal exam link security: 256-bit random token, ONLY its hash stored, scoped to one assignment, validity window, revocable, optional single-active-device binding, PIN/birth-year challenge on first open, rate limits, alerts on multi-device use. Session after validation via HttpOnly+Secure+SameSite=Strict cookie or short-lived token.
7) File uploads: magic-byte validation, size limits, separate origin, no execution, malware-scan hook.
8) Infrastructure: non-root containers, internal-only network (only Nginx is public), DB/Redis never exposed, automated dependency/container scanning, automatic restart and health checks.
9) Audit: append-only, hash-chained audit log for every admin/grader action (who, what, when, before/after, reason).
10) AI safety: treat student text as untrusted data (prompt-injection defense), strip PII before sending, AI output is advisory only and always human-confirmed.
11) Backups: automated PostgreSQL WAL + point-in-time recovery, periodic restore tests documented.
12) Observability: structured logs, Prometheus metrics, Grafana dashboards, alerts. Graceful degradation: if telemetry or AI is down, the exam continues unaffected.
Deliver a threat model (STRIDE-style) in Phase 0 and a security checklist per phase.

# 6. ANTI-CHEATING (camera-free, mic-free, signal-based)
Principle: client-side detection is never perfect and the client can always be tampered with. Collect signals → compute weighted, explainable risk score → flag for HUMAN review. NEVER auto-fail on a single signal. Weights/thresholds are configurable per exam; minimize false positives (mobile notification shade, OS dialogs, keyboards). Be explicit and honest about what is unreliable (e.g., iOS screenshot detection, DevTools detection).

Client signals (batched, timestamped relative to attempt start, tagged with question ID):
- Tab/app switch and focus loss (visibilitychange, blur/focus, pagehide) with duration and count.
- Fullscreen enter/exit (Fullscreen API where supported; graceful fallback on iOS).
- Copy/cut/paste/drag-drop/selection/context menu/print and view-source/devtools shortcuts; paste size in writing fields.
- DevTools heuristics (weak signal, low weight).
- Resize/split-screen/orientation/viewport anomalies.
- Multiple tabs of the same attempt (BroadcastChannel + localStorage lock) and concurrent sessions/devices (server session token + lightweight non-invasive fingerprint: UA, platform, screen size, timezone, language).
- IP change, network change, long offline gaps, clock manipulation (client vs server drift).
- Behavior: per-question response time, suspiciously fast or uniform timing, idle-then-burst, answer-change patterns; typing STATISTICS only (avg inter-key interval, burstiness, paste ratio, backspace ratio), NEVER keylogging.
- Mobile: backgrounding, screen lock, page freeze/resume, back-button, reload attempts.

Server/post-hoc analysis (async workers):
- Server-authoritative timer; reject late submissions beyond a grace period.
- Per-attempt seeded randomization of question order, option order, and optional parameterized variants.
- Cross-student similarity: identical wrong-answer patterns, identical sequences, synchronized timing; near-identical writing (shingling/MinHash/cosine). Heavy similarity computation must be isolated in a worker module with a clean interface (so it can be replaced by a native/Rust implementation later).
- Writing heuristics: similarity vs. bank/other submissions, stylometric jump vs. the student's history, optional AI-text likelihood (advisory, clearly labeled unreliable).
- Risk timeline per attempt with explainable breakdown ("why flagged") and raw event timeline.
- Per-exam integrity policy: strictness level, enabled signals, student-facing warnings ("You left the exam tab; this is recorded"), max violations before notifying a proctor, optional auto-lock (OFF by default).
- Show students a clear integrity/privacy notice before the exam. Collect only necessary telemetry and document each signal: what it detects, false-positive risks, default weight.

# 7. QUESTION TYPES (plugin-style, extensible)
Each type = schema (Zod) + authoring UI + student renderer + grading strategy (auto/manual/hybrid) + analytics tags, registered through a QuestionTypeRegistry (Open/Closed principle: adding a type must not modify existing types).
- Multiple choice (single answer, default 4 options, configurable) and multiple-select
- True/False/Not Given and Yes/No/Not Given
- Fill in the blank (accepted-answer list, case/spacing/spelling-tolerance, regex)
- Cloze passage (dropdown or typed blanks)
- Word formation / sentence transformation (key word)
- Error identification / correction
- Matching (headings↔paragraphs, words↔definitions), drag-and-drop
- Sentence/paragraph re-ordering
- Reading comprehension (passage + question group with shared stimulus)
- Listening (audio with max play count, no seeking, preloaded, + question group)
- Short answer (keyword/rule auto-grading + manual fallback)
- Writing/essay (word limits, rubric-based manual grading, optional AI-assisted scoring)
- Speaking: OUT OF SCOPE (no mic) but keep the architecture ready.
Question metadata: skill (grammar, vocabulary, reading, listening, writing), sub-skill/topic (tenses, prepositions, conditionals, collocations…), CEFR level, difficulty estimate (updated from real data), tags, version history, status (draft/approved/retired), author, media, explanation/feedback.

# 8. ADMIN PANEL
8.1 Student management: CRUD, bulk import (CSV/XLSX), classes/groups, membership requests (admin approve/reject or direct add), join codes, activate/deactivate, reset password, merge duplicates, notes, export.
8.2 Exam management: sections, time limits, manual or blueprint-based question selection (e.g., "10 grammar B1 + 5 vocabulary B2 + 1 reading group"), scheduling window, attempts allowed, shuffle settings, navigation policy (free/forward-only), results policy (immediate/after grading/never), integrity policy, assignment to students/classes/groups with individual overrides (extra time, accommodations, re-attempt).
8.3 Question bank: CRUD, search/filter on all metadata, import/export (JSON/CSV/QTI-lite), duplicate detection, versioning, bulk tag editing, preview as student.
8.4 Usage history and item analytics: for every question, which exams used it and when; for every (student × exam × question): answer, correct/incorrect/partial, time spent, changes. Item statistics: difficulty (p-value), discrimination index, distractor analysis, average time, bad-item flags.
8.5 Repetition control (global defaults + per-exam override):
  a) Cross-exam cooldown: do not give a student a question seen in their last N exams or within N days; configurable fallback when the pool is exhausted (warn admin / relax rule / oldest-seen first).
  b) Within-exam adjacency: no consecutive repeats of the same question, passage, skill/sub-skill tag, or question type (configurable) via a constraint-based shuffle that degrades gracefully when unsatisfiable and reports it.
  c) Optional equivalent-difficulty exam variants (A/B/C).
8.6 Student analytics: strengths/weaknesses by skill, sub-skill, question type and CEFR level; trends; time-management profile; comparison with class average; suggested focus areas; class and exam reports; PDF/CSV export.
8.7 Grading and review center: queue for manual grading (writing, short answer, flagged items), grader assignment, rubric scoring with inline comments, double-marking, moderation/override with reason, audit trail. Attempt review: answers, correct answers, time per question, event timeline, risk breakdown, side-by-side similarity view. Integrity case workflow: flagged → under review → decision (cleared / warning / invalidate / retake allowed) + notes + student notification; all logged.
8.8 AI agent layer: provider-agnostic interface (adapter pattern), API key management, per-feature toggles, cost/usage limits, queue + retry, caching, full prompt/response logging, PII minimization, versioned prompt templates in DB, agent registry for adding agents later. Initial agents: writing/short-answer scoring suggestions with rubric feedback (human-confirmed), draft question/distractor/explanation generation (draft status, needs approval), integrity-case summaries, personalized student study feedback. The external AI provider must be swappable (including a self-hosted/local model) because external API access may be restricted.

# 9. STUDENT (CLIENT) AREA
- Sign-up (email/phone + password; email verification optional), request to join a class by code or selection; access after admin approval (or auto-approve per class setting).
- Personal exam link per (student × assignment): opens DIRECTLY into the exam with no login, after a short pre-check page (browser compatibility, integrity notice, fullscreen prompt, network test, bundle pre-download). Bundle is cached for brief connection loss. Define and implement rules for link-leak risk (PIN/birth-year challenge, device binding, rate limits, multi-device alerts).
- Exam runner: distraction-free UI, question navigator, flag-for-review, autosave indicator, server-synced countdown, accessibility (keyboard, screen reader, font size), recorded-event warnings, resilient submit with confirmation and retry. Autosave uses sequence numbers and idempotency keys; offline answers sync deterministically when back online; final answers are append-only/versioned.
- Results and history: past exams, scores, section/skill breakdown, answer review and explanations (only as allowed by the exam's results policy), progress charts, downloadable results.
- Profile, class memberships, notifications (assigned exam, results ready, integrity decision).

# 10. DATA MODEL (deliver ERD + SQL migrations)
At least: users, roles, classes, class_memberships (+requests), questions, question_versions, question_media, passages/stimuli, tags/skills, exams, exam_sections, exam_blueprints, exam_assignments, exam_links, attempts, attempt_questions (order/seed/option order), responses, response_grades, rubrics, grading_assignments, integrity_events (partitioned/compact), risk_scores, integrity_cases, question_usage_history, item_statistics, student_skill_stats (aggregated), ai_jobs, audit_logs, notifications, settings. Include indexes, constraints, partitioning/archiving strategy for integrity_events and responses, and RLS policies.

# 11. CODE QUALITY (MANDATORY, reviewed in every phase)
Clean Code rules:
- Meaningful, intention-revealing names; no abbreviations or magic numbers (use named constants/config).
- Small functions that do ONE thing (target ≤ 20–30 lines, low cyclomatic complexity); small files/classes with a single clear purpose; no deep nesting (prefer early returns/guard clauses).
- DRY without over-abstraction; no dead code, no commented-out code, no TODOs left without a tracked issue.
- Explicit error handling with typed domain errors (no swallowed exceptions, no generic `catch {}`), consistent error responses, no `any` (strict TypeScript, `unknown` + narrowing).
- Pure functions for business logic (grading, randomization, constraint solver, risk scoring) so they are trivially unit-testable; side effects (DB, Redis, HTTP, time, randomness) isolated at the edges and injected (clock and RNG must be injectable for deterministic tests).

SOLID principles (apply visibly and mention where in code comments/README):
- S: each module/class/function has one reason to change (e.g., separate grading, scoring, persistence, and presentation).
- O: extend via registries/strategies (question types, grading strategies, risk signals, AI providers, repetition rules) rather than editing existing code.
- L: all implementations of an interface (e.g., AiProvider, GradingStrategy, StorageAdapter) must be fully substitutable; include contract tests that every implementation passes.
- I: small, focused interfaces; no "god" interfaces/services.
- D: depend on abstractions; use dependency injection (constructor injection or a lightweight DI container); the domain layer must not import infrastructure code (hexagonal/ports-and-adapters inside each module: domain → application → infrastructure → transport).

Commenting rules:
- Every exported function, class, interface, and module has a TSDoc comment explaining WHAT it does, its parameters/return/throws, and any important invariants.
- Inline comments explain WHY (design decisions, trade-offs, security reasons, non-obvious algorithms, known limitations or false-positive risks), not WHAT the code obviously does.
- Security-critical and algorithmic code (token hashing, timer logic, constraint solver, risk scoring, similarity) must have clear explanatory comments including complexity and edge cases.
- Each module has a short README describing responsibility, public interface, and dependencies.
- Keep comments accurate; update them with the code.

Additional engineering standards: consistent folder structure per module, conventional commits, ADRs (architecture decision records) for major decisions, no secrets in code, environment-based configuration validated at startup, database migrations versioned and reversible where possible.

# 11B. TESTING STRATEGY (MANDATORY, part of the Definition of Done)
A phase is NOT complete unless its tests are written, passing in CI, and meet the thresholds below. Write tests together with the code (test-first for pure business logic: grading, randomization, constraint solver, risk scoring, similarity).

Test pyramid and tools:
- Unit (Vitest): fast, isolated, no network/DB. Use injected fake Clock and seeded RNG for determinism. Target: ≥ 90% line/branch coverage for domain logic (grading strategies, repetition-control engine, constraint solver, risk scoring, token/link logic, timer logic); ≥ 80% overall.
- Property-based (fast-check): for the constraint solver (never violates adjacency rules when a solution exists; always terminates; reports unsatisfiable constraints), randomization (same seed → same order; different seeds → different orders), and answer normalization in fill-in-the-blank grading.
- Integration (Fastify inject/Supertest + real PostgreSQL and Redis via Testcontainers): every API route (success, validation error, unauthorized, forbidden, rate-limited), repositories, migrations (apply from scratch, apply on seeded data, rollback where supported), BullMQ jobs, idempotent autosave/submit.
- Contract tests: one shared test suite per interface (AiProvider, GradingStrategy, StorageAdapter, RiskSignal, QuestionType) run against EVERY implementation (Liskov).
- Security tests: RBAC matrix test (every role × every route), RLS tests proving a student can never read another student's data even with direct SQL under the Exam API role, verification that answer keys never appear in any Exam API response or exam bundle, personal-link tests (expired, revoked, wrong PIN, reused on second device, brute-force lockout), CSRF/XSS/injection tests, audit-log hash-chain integrity test, AI prompt-injection test cases.
- End-to-end (Playwright, desktop + mobile viewport): full student flow (link → pre-check → exam → submit → results), offline mid-exam and reconnect with deterministic sync, reload/resume, second-tab and second-device detection, server-timer expiry and late-submission rejection, admin flows (create exam, assign, grade, resolve integrity case), RTL and LTR rendering.
- Integrity-signal tests: simulate each client signal (tab switch, paste, resize, fullscreen exit, clock drift, etc.) and assert the correct batched event reaches the pipeline and the risk score changes as documented; include false-positive scenarios (e.g., mobile notification shade) that must NOT raise the score above the threshold.
- Load (k6): scenarios from section 4 (start spike, steady state, submit spike) with pass/fail thresholds (p95 < 500 ms, errors < 0.1%) wired as CI-optional jobs with a documented report.
- Accessibility: automated axe checks on the exam runner and key admin pages.

Rules:
- Tests must be deterministic (no real time, no real randomness, no sleeps), independent, and fast; every bug fix starts with a failing regression test.
- Test names describe behavior ("rejects submission after grace period"), structure follows Arrange-Act-Assert, no logic in tests, no shared mutable state, test data via factories/builders and seed scripts.
- Do not mock what you own at the domain level; mock only at ports (DB, Redis, HTTP, AI provider).
- CI blocks merge on failing tests, coverage below thresholds, or flaky tests (quarantine + tracked issue).
- Each phase delivers a short "Test report": what is covered, coverage numbers, what is intentionally not covered and why.

# 12. DELIVERY PLAN (stop after each phase and wait for my "continue")
Phase 0: Architecture document: component/data-flow/telemetry diagrams, ERD, API list, risk-scoring design, repetition-control algorithm, performance budget, threat model, assumptions, folder structure, coding conventions (ESLint/Prettier configs), test strategy and CI pipeline design.
Phase 1: Monorepo scaffold, Docker Compose, CI, auth/RBAC (2FA for admin), student and class management, admin shell, i18n/RTL.
Phase 2: Question bank + all question types (authoring, rendering, auto-grading) + media.
Phase 3: Exam builder, blueprints, assignment, repetition-control engine, personal exam links.
Phase 4: Exam runner (offline-tolerant, server timer, autosave, bundle pre-download) + telemetry collector + integrity signals + Ingest pipeline.
Phase 5: Risk scoring, similarity jobs, integrity case workflow, manual grading center.
Phase 6: Analytics (student/class/item) and student history area.
Phase 7: AI agent layer, hardening, k6 load tests (500 → 800 users, including start spike and submit spike), observability, documentation, deployment guide.

For every phase deliver: complete working code (no placeholders or pseudo-code), tests as defined in section 11B (a phase without passing tests meeting the thresholds is considered incomplete), a "Test report", migrations, seed data, README updates, a short "SOLID/Clean Code self-review" listing how the phase complies with section 11 and any justified exceptions, and a security checklist.

# 13. HONESTY CLAUSE
If any requirement is infeasible or unreliable in a browser (e.g., reliable screenshot detection on iOS, perfect cheating detection, preventing a second device), say so explicitly, state the false-positive/false-negative risk, and propose the best honest alternative instead of pretending. Report performance numbers as estimates until measured by the load tests.