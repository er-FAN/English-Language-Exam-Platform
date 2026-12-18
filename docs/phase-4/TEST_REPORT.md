# Phase 4 — Test Report

## Executed Tests (`npx --yes tsx --test src/domain/*.test.ts`)
- **Exam Runner (`examRunner.test.ts`):**
  - Verifies key-free pre-downloaded bundle strips `answerKey`/`explanation` and yields deterministic SHA-256 digest.
  - Verifies server-offset countdown rejects local clock rollback attacks.
  - Verifies `forward_only` navigation blocks backward jumps.
  - Verifies idempotent autosave batch ingestion deduplicates replays and ignores stale out-of-order revisions.
  - Verifies server-side submit grading scores objective items and routes essays to manual review.
- **Telemetry & Ingest (`telemetryIngest.test.ts`):**
  - Verifies privacy-safe typing stats return aggregate rates only.
  - Verifies `ingestTelemetryBatch` deduplicates idempotency keys and rejects forbidden raw-keystroke payloads.
  - Verifies Phase 0 mobile dampening (`0.65×`) reduces notification-shade false positives below desktop thresholds with `autoFailAllowed: false`.
- **Regression Suites:** **45/45 tests passing, 0 failed**.
