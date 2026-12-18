# Phase 6 — Design & Trade-Offs (Analytics & Student History)

## Scope
Deliver cohort analytics, Classical Test Theory (CTT) item psychometrics, and a results-policy-aware student history view backed by reversible SQL views and RLS policies.

## Database Views (`/packages/db/migrations/0006_phase6_analytics_and_history.sql`)
- **`v_student_attempt_history`**: Projects student attempts while enforcing `results_policy` (`'never'` and pending `'after_grading'`) inside SQL so raw scores and percentages evaluate to `NULL` before leaving the database.
- **`v_item_analytics`**: Aggregates attempts and mean difficulty (`p-value`) per question with `role_exam_api` explicitly excluded from staff item-health diagnostics.
- **Reversible rollback**: `/packages/db/migrations/0006_down.sql` cleanly drops both views.

## Psychometric Model (`src/domain/analytics.ts`)
- **Cohort statistics**: Computes mean, median, min, max, population standard deviation, and configurable pass rate (default `60%`).
- **CTT Difficulty (`p`)**: Mean item score divided by `maxScore`, clamped to `[0, 1]`. Items with `p < 0.20` are flagged `too_hard`; `p > 0.90` are flagged `too_easy`.
- **CTT Discrimination (`D`)**: Upper 27% minus Lower 27% group mean normalized score (`round(n * 0.27)`, minimum 1). `D < 0` flags `negative_discrimination` (urgent key/stem review); `0 <= D < 0.15` flags `poor_discrimination`.
- **Trade-off**: CTT is chosen over Item Response Theory (IRT 2PL/3PL) because CTT works deterministically on small classroom cohorts (8–100 takers) without nonlinear parameter estimation or heavy worker compute on a 4 vCPU / 8 GB RAM host.

## UI Decisions (`src/components/phase6/AnalyticsView.tsx`)
- **Zero-dependency inline SVG chart**: Student score progression renders as a crisp inline SVG polyline with Y-axis gridlines and accessible labels, avoiding heavy charting bundles.
- **BiDi & Localization**: Ratios, scores, dates, and charts force `dir="ltr"` inside Persian RTL mode; layout uses logical properties (`text-start`/`text-end`, `border-e`).
- **Formula-safe CSV export**: Prefix-neutralizes spreadsheet formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading single quote.

## Preview Scope Note
- The live Admin Shell preview uses deterministic sample attempt records (`src/data/phase6Seed.ts`) to demonstrate all three `results_policy` states (`released`, `pending_grading`, `withheld`). Production deployments query the PostgreSQL views under RLS.
