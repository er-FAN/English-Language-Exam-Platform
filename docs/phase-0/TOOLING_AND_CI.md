# Phase 0 — Monorepo Structure, Tooling, Test Strategy & CI Pipeline

## 1. Monorepo Folder Structure (pnpm Workspaces + Turborepo)

```text
lexicon-assess/
├── apps/
│   ├── exam-api/                 # Fastify entry point (role_exam_api only)
│   ├── admin-api/                # Fastify entry point (role_admin_api + 2FA)
│   ├── telemetry-ingest/         # Write-only Fastify -> Redis Stream (Rust-ready)
│   ├── workers/                  # BullMQ workers (flush, risk, similarity, AI, analytics)
│   └── web/                      # React + Vite SPA (lazy exam-runner & admin chunks, PWA)
├── packages/
│   ├── contracts/                # Shared Zod schemas, DTOs, OpenAPI generators
│   ├── domain-core/              # Pure logic: grading, RNG, repetition, risk scoring, timer
│   ├── db/                       # Drizzle schemas, SQL migrations, RLS policies, seeds
│   ├── modules/                  # 12 bounded modules (domain/application/infrastructure/transport)
│   │   ├── identity-access/
│   │   ├── students-classes/
│   │   ├── question-bank/
│   │   ├── exams/
│   │   ├── assignments-links/
│   │   ├── exam-runtime/
│   │   ├── telemetry-integrity/
│   │   ├── grading-review/
│   │   ├── analytics/
│   │   ├── ai-agents/
│   │   ├── notifications/
│   │   └── audit/
│   ├── ui/                       # Accessible Radix UI primitives + RTL logical utilities
│   └── config/                   # Shared tsconfig, eslint, prettier configs
├── infra/
│   ├── docker-compose.yml
│   ├── nginx/
│   ├── pgbouncer/
│   ├── prometheus/
│   └── grafana/
├── tests/
│   ├── e2e/                      # Playwright (desktop + mobile + offline + RTL/LTR + axe)
│   ├── security/                 # RBAC matrix, RLS direct SQL, key-leak scan, link tests
│   └── load/                     # k6 (start-spike, steady-state, submit-spike)
└── docs/
    ├── phase-0/
    └── adr/                      # Architecture Decision Records
```

## 2. Strict ESLint (`eslint.config.mjs`)

```js
import tseslint from 'typescript-eslint';
export default tseslint.config(
  ...tseslint.configs.strictTypeChecked,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      complexity: ['error', 10],
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 40, skipBlankLines: true, skipComments: true }],
      'no-console': 'error',
    },
  },
);
```

## 3. Prettier (`.prettierrc.json`)

```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

## 4. Test Pyramid & Coverage Gates

- **Unit (Vitest):** Pure domain logic with injected `Clock` and seeded `Rng`. Gate: **≥ 90% line/branch** in `packages/domain-core` and module `domain/`; **≥ 80% overall**.
- **Property-Based (`fast-check`):** Constraint solver (satisfiability, termination, violation reporting), seeded shuffle determinism, fill-in-the-blank normalization.
- **Integration (Fastify `inject` + Testcontainers):** Real PostgreSQL 16 + Redis 7 for route tests, migrations from scratch & rollback, BullMQ jobs, idempotent sync/submit.
- **Contract Tests:** Shared Liskov suites for `AiProvider`, `GradingStrategy`, `StorageAdapter`, `RiskSignal`, `QuestionTypePlugin`.
- **Security Tests:** RBAC matrix (every role × route), direct SQL RLS proof under `role_exam_api`, key-leak scanner on bundles & API responses, personal-link expiry/revocation/lockout, audit hash-chain tamper detection, AI prompt-injection suite.
- **E2E (Playwright + axe):** Desktop (1440×900) & mobile (390×844), offline mid-exam reconnect, multi-tab detection, server-timer expiry, RTL/LTR layout checks, axe accessibility gate.
- **Load (`k6`):** Optional CI manual/nightly workflow enforcing `p95 < 500 ms` and `error_rate < 0.1%`.

## 5. GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)

Stages executed on every PR:
1. `lint-and-typecheck`: ESLint strict + Prettier check + `tsc --noEmit` across all workspaces.
2. `unit-and-property`: Vitest + `fast-check` + coverage threshold gate (blocks merge if below 90%/80%).
3. `integration-and-security`: Testcontainers Postgres/Redis + migration checks + RBAC/RLS/key-leak suites.
4. `build-and-scan`: Turborepo build + `pnpm audit --prod` + Trivy container image scan.
5. `e2e-and-a11y`: Playwright smoke suite (desktop + mobile + RTL) + axe checks.
6. `load-test` (manual dispatch / release tag): `k6` 500 → 800 VUs report artifact.
