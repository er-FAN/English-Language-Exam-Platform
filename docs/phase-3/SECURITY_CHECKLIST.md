# Phase 3 — Security Checklist

- [x] **High-Entropy Tokens:** 256-bit CSPRNG (`crypto.getRandomValues(new Uint8Array(32))`) base64url tokens.
- [x] **Hash-Only Storage:** PostgreSQL and UI state store ONLY lowercase 64-hex `SHA-256` digests (`token_hash`). Raw tokens are shown once at issuance.
- [x] **Constant-Time Digest Comparison:** `safeEqualHex` compares hashes without early exit.
- [x] **Salted PIN/Birth-Year Challenge:** Per-link 128-bit random salt + `SHA-256`; never logged or persisted in plaintext.
- [x] **Brute-Force Lockout:** 5 consecutive wrong PIN attempts trigger a 15-minute lockout.
- [x] **Immediate Revocation & Bounded Window:** `revoked`, `NOT_YET_VALID`, and `EXPIRED` states fail closed before PIN or device checks.
- [x] **DB Least Privilege:** `REVOKE ALL ON personal_exam_links FROM PUBLIC, role_exam_api;` enforced in `0003_phase3_exams_blueprints_links.sql`.
- [x] **Honesty Disclosure:** Single-device binding uses a heuristic browser hint, not hardware attestation; second-device detections raise human-reviewed alerts rather than silent auto-fail.
