# Phase 1 — Design Decisions & Trade-Offs

For Phase 1 we scaffolded the pnpm/Turborepo workspace config, strict ESLint/Prettier rules, GitHub Actions CI pipeline, non-root Docker Compose stack (Nginx TLS 1.3 + PgBouncer transaction mode + PostgreSQL 16 + Redis 7 + MinIO + Prometheus/Grafana), reversible SQL migrations (`0001_phase1_identity_students_classes.sql` / `0001_down.sql`), and deterministic seed data alongside a working interactive Admin Shell featuring mandatory RFC 6238 TOTP 2FA, RBAC permission guards, student/class management with CSV import/export and duplicate merging, an append-only SHA-256 hash-chained audit ledger, and EN/FA RTL + Jalali calendar support.

**Key Trade-Offs:**
- Using standard Web Crypto (`crypto.subtle`) for RFC 6238 HMAC-SHA1 TOTP and SHA-256 audit hash chaining avoids custom crypto code and runs identically in both Node 22 tests and browser sandboxes without adding native dependencies.
- Using `Intl.DateTimeFormat('fa-IR-u-ca-persian')` renders Jalali dates natively with zero bundle bloat; older environments fall back cleanly to ISO dates.
- The live preview runs as a client-side sandbox for the admin shell while real production PostgreSQL/Docker/CI artifacts live directly in `/packages/db/`, `/infra/`, and `/.github/workflows/ci.yml`.
