# Lexicon Assess — English Language Exam Platform

Production-grade, browser-based **English Language Exam Platform** designed for 500–800 concurrent takers on a single 4 vCPU / 8 GB RAM NVMe host, with strict RTL/LTR (Persian + English) support, optional Jalali dates, zero camera/mic permissions, and human-reviewed signal-based integrity.

## Completed Phases
- **Phase 0 (`/docs/phase-0/`):** System architecture, Mermaid diagrams, 33-table ERD, RLS & key-free projection view, API matrix, explainable risk-scoring engine, repetition-control constraint solver, performance budget (*Estimated pending k6*), STRIDE threat model, Honesty Clause disclosures, and monorepo/CI design.
- **Phase 1 (`/docs/phase-1/`):**
  - Monorepo & tooling scaffold (`pnpm-workspace.yaml`, `turbo.json`, `eslint.config.mjs`, `.prettierrc.json`, `.github/workflows/ci.yml`).
  - Self-hosted Docker Compose stack (`/infra/docker-compose.yml`, Nginx TLS 1.3 + CSP, PgBouncer transaction mode, Prometheus).
  - Reversible PostgreSQL migrations & seeds (`/packages/db/migrations/0001_phase1_identity_students_classes.sql`, `0001_down.sql`, `/packages/db/seeds/0001_seed_phase1.sql`).
  - Interactive Admin Shell: Staff Login + mandatory RFC 6238 TOTP 2FA, Student CRUD + CSV import/export + duplicate merge, Class & join-request approval workflow, live RBAC matrix tester, append-only SHA-256 hash-chained Audit Log with tamper detection, EN/FA RTL & Jalali calendar toggles.
- **Phase 2 (`/docs/phase-2/`):**
  - Reversible PostgreSQL migrations & seeds (`/packages/db/migrations/0002_phase2_question_bank_media.sql`, `0002_down.sql`, `/packages/db/seeds/0002_seed_phase2.sql`) with isolated `answer_key` and student-safe `v_questions_student_safe` view.
  - Extensible `QuestionTypeRegistry` supporting 13 active English exam question types (auto, hybrid, and manual grading), spelling tolerance, ReDoS-bounded regex checks, and normalized-stem duplicate detection (`speaking` explicitly documented out of scope).
  - Media magic-byte signature validation (`PNG`/`JPEG`/`WebP`/`OGG`/`WAV`/`MP3`, 25 MB limit) blocking disguised script uploads.
  - Interactive Question Bank UI & key-free Preview as Student modal (including listening play-count cap enforcement and JSON export).
- **Phase 3 (`/docs/phase-3/`):**
  - Reversible PostgreSQL migrations & seeds (`/packages/db/migrations/0003_phase3_exams_blueprints_links.sql`, `0003_down.sql`, `/packages/db/seeds/0003_seed_phase3.sql`) covering exams, sections, blueprint rules, variants, assignments/overrides, exposure tracking, and hash-only `personal_exam_links` (revoked from `role_exam_api`).
  - Deterministic `examBuilder.ts` reusing Phase 0's repetition-control solver to generate balanced A/B/C variants, enforce cross-exam cooldowns, and resolve highest-wins student accommodations.
  - Web Crypto `personalLinks.ts` issuing 256-bit random tokens displayed once, storing only SHA-256 digests + salted PIN/birth-year hashes with 5-attempt lockout, revocation, and heuristic single-device binding alerts.
  - Interactive **Exams & Links** workspace in the Admin Shell (blueprint rule editor, A/B/C variant preview, policies & cooldown, assignments/overrides, and Personal Links issuer/verifier).
- **Phase 4 (`/docs/phase-4/`):**
  - Reversible PostgreSQL migrations & seeds (`/packages/db/migrations/0004_phase4_attempts_autosave_telemetry.sql`, `0004_down.sql`, `/packages/db/seeds/0004_seed_phase4.sql`) adding `attempts`, `attempt_answers`, `idempotency_keys`, and monthly-partitioned `attempt_telemetry_events` with RLS.
  - Pure `examRunner.ts` (key-free SHA-256 pre-downloaded bundles, server clock-offset timer, `forward_only` guard, idempotent offline autosave queue, server-side submit grading) and `telemetryIngest.ts` (camera/mic-free signals, raw-keystroke blocking, idempotency deduplication, Phase 0 risk-score integration).
  - Interactive **Exam Runner** & **Telemetry & Ingest** views inside the Admin Shell.
- **Phase 5 (`/docs/phase-5/`):**
  - Reversible PostgreSQL migrations & seeds (`/packages/db/migrations/0005_phase5_integrity_similarity_grading.sql`, `0005_down.sql`, `/packages/db/seeds/0005_seed_phase5.sql`) adding `similarity_matches`, `integrity_cases` (mandatory rationale CHECK), and `grading_rubric_scores` revoked from `role_exam_api`.
  - Pure `similarity.ts` (word 3-gram Jaccard + shared wrong-answer correlation), `integrityCases.ts` (human-only workflow), and `manualGrading.ts` (double-blind IELTS rubric + inter-rater delta alerts).
  - Interactive **Integrity & Grading** workspace in the Admin Shell.
- **Phase 6 (`/docs/phase-6/`):**
  - Reversible PostgreSQL views & seeds (`/packages/db/migrations/0006_phase6_analytics_and_history.sql`, `0006_down.sql`, `/packages/db/seeds/0006_seed_phase6.sql`) adding `v_student_attempt_history` (enforcing `results_policy` `'never'` and pending `'after_grading'`) and `v_item_analytics` with RLS grants.
  - Pure `analytics.ts` (cohort mean/median/SD/pass rate, CTT difficulty `p` & Upper/Lower 27% discrimination `D`, skill averages, policy-aware student history projection, formula-safe CSV export).
  - Interactive **Analytics & History** workspace in the Admin Shell with inline SVG progression chart and `Needs Review Only` psychometric filter.
- **Phase 7 (Complete — `/docs/phase-7/`):**
  - Reversible PostgreSQL migration & seed (`/packages/db/migrations/0007_phase7_ai_agents_and_ops.sql`, `0007_down.sql`, `/packages/db/seeds/0007_seed_phase7.sql`) adding `ai_agent_configs`, versioned `ai_prompt_templates`, and PII-redacted `ai_invocation_logs` isolated from `role_exam_api`.
  - Pure `aiAgentLayer.ts` (provider-agnostic `AiProviderAdapter`, offline local adapter, PII redaction, per-feature toggles, token/USD caps, deterministic caching, retry degradation, human confirmation, k6 threshold evaluator).
  - Interactive **AI & Operations** workspace in the Admin Shell.
  - k6 load test suite (`/tests/load/exam-500-to-800.js`), Prometheus alert rules (`/infra/prometheus/alerts.yml`), Grafana dashboard JSON (`/infra/grafana/lexicon-assess-dashboard.json`), PostgreSQL backup/restore drill script (`/infra/scripts/backup_wal_restore_check.sh`), and production deployment guide (`/docs/phase-7/DEPLOYMENT_GUIDE.md`).

## Verification
- Unit tests: `npx --yes tsx --test src/domain/*.test.ts` (56/56 passing)
- Type check: `npm run lint` (`tsc --noEmit`)
- Build: `npm run build`
