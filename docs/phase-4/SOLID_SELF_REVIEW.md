# Phase 4 — SOLID & Clean Code Self-Review

- **Single Responsibility:** `examRunner.ts` isolates bundle projection, clock-offset timing, offline delta queueing, and server grading; `telemetryIngest.ts` owns privacy-safe validation and batch deduplication; React components (`ExamRunnerView.tsx`, `TelemetryIngestPanel.tsx`) render state cleanly.
- **Reuse Over Duplication:** Directly calls `toStudentSafeQuestion()`, `DEFAULT_QUESTION_TYPE_REGISTRY`, `sha256Hex()`, and Phase 0's `evaluateRiskScore()` without copying logic.
- **Explicit Failure Modes:** Forbidden raw-text telemetry fields are actively rejected (`rejected` counter incremented); offline submits are blocked until the queue flushes cleanly.
