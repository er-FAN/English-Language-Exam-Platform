# Phase 4 — Design Decisions & Trade-offs

1. **Key-Free Bundle Pre-Download (`examRunner.ts`):**
   - Strips `answerKey` and `explanation` via `toStudentSafeQuestion()` and computes a deterministic SHA-256 digest before the exam begins.
   - Trade-off: Adds a small pre-exam download step, eliminating `T=0` database read storms and keeping grading strictly server-side at submit time.

2. **Server-Authoritative Clock-Offset Timer:**
   - Computes `clockOffsetMs = serverNowMs - clientNowMs` at bundle issuance so rolling back the student's local device clock cannot extend exam time.

3. **Offline-Tolerant Idempotent Autosave Queue:**
   - Queues versioned deltas (`idempotencyKey = auto:<attempt>:<question>:r<rev>`) locally when offline and flushes in order on reconnect; `ingestAutosaveBatch` skips duplicate keys and ignores stale revisions.

4. **Privacy-Safe Telemetry Ingest (`telemetryIngest.ts`, `0004_phase4_attempts_autosave_telemetry.sql`):**
   - Partitioned monthly in PostgreSQL (`attempt_telemetry_events`) for fast retention pruning.
   - Rejects raw keystrokes/clipboard text keys (`rawText`, `keystrokes`, `pastedText`, `clipboard`, `audioBlob`, `videoBlob`).
   - Reuses Phase 0's `evaluateRiskScore()` directly (`autoFailAllowed: false`, mobile `0.65×` dampening, iOS screenshot weight `0`).
