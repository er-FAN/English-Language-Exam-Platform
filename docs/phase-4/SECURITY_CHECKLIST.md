# Phase 4 — Security Checklist

- [x] **Zero Answer Key Leakage:** Pre-downloaded exam bundle runs through `toStudentSafeQuestion()` with SHA-256 integrity hash.
- [x] **Tamper-Resistant Timer:** Countdown uses server-issued `expiresAtServerMs` + `clockOffsetMs`, not local wall clock.
- [x] **Idempotent At-Most-Once Writes:** `idempotency_keys` table and domain guards deduplicate replayed autosave/telemetry batches.
- [x] **No Invasive Permissions:** Zero camera, microphone, or screen-recording APIs requested.
- [x] **No Raw Keystroke / Clipboard Storage:** Ingest pipeline actively rejects `rawText`, `keystrokes`, `pastedText`, `clipboard`, `audioBlob`, and `videoBlob` keys.
- [x] **Human-Reviewed Integrity Only:** `autoFailAllowed` is statically typed `false`; mobile dampening protects against transient notification-shade false positives.
- [x] **DB RLS Enforcement:** `role_exam_api` can access only the owning student's attempts and answers via transaction-local `app.current_student_id`.
