# Phase 3 — Design Decisions & Trade-offs

1. **SHA-256-Only Personal Link Storage (`personalLinks.ts`, `0003_phase3_exams_blueprints_links.sql`):**
   - Raw 256-bit tokens (32 CSPRNG bytes, base64url) are displayed once at issuance and never persisted. Only `SHA-256(token)` hex digests and short non-secret hints (`abcd…wxyz`) are stored.
   - Trade-off: Lost links cannot be recovered by admins; they must be revoked and reissued. That is strictly safer than storing encrypted or plaintext bearer links.

2. **Reusing the Phase 0 Repetition-Control Solver (`examBuilder.ts`):**
   - `buildSingleVariant` directly imports `applyCrossExamCooldown`, `deterministicShuffle`, and `solveConstrainedShuffle` from `src/domain/repetition.ts`.
   - Trade-off: A/B/C variants use deterministic offset seeds (`base`, `+1013`, `+2027`) with difficulty-spread reporting (`balanced <= 0.1`). If a small question bank cannot satisfy a cooldown or blueprint rule, the engine warns explicitly rather than looping forever or silently relaxing rules.

3. **Heuristic Single-Device Binding (Honesty Clause):**
   - Binding hashes a browser device hint (`device:<id>`) and raises a `DEVICE_MISMATCH_ALERT` flag for human proctor review rather than claiming hardware-grade attestation or auto-disqualifying a student.

4. **Salted PIN / Birth-Year Lockout:**
   - Optional 4–6 digit challenges store per-link 128-bit salts with SHA-256 hashes and enforce constant-time comparison (`safeEqualHex`) plus a 5-failure / 15-minute lockout.
