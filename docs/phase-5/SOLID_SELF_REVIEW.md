# Phase 5 — SOLID & Clean Code Self-Review

- **Single Responsibility:** Separate domain modules for `similarity.ts`, `integrityCases.ts`, and `manualGrading.ts`; thin UI shell in `IntegrityAndGradingView.tsx`.
- **RBAC Enforcement:** `integrity:decide` and `grading:score` gate mutations in the component and audit trail (mirroring PostgreSQL RLS policies).
- **Zero Duplication:** Reuses Phase 0's `SignalBreakdownItem` / `RiskLevel` types and Phase 1's SHA-256 audit chain directly.
