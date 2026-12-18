# Phase 1 — Test Report

## Executed Tests (`npx --yes tsx --test src/domain/*.test.ts`)
- **Total:** 24 tests passed, 0 failed (`duration ~1.07s`).
- `authRbac.test.ts` (4 tests): Mandatory 2FA block (`MFA_REQUIRED`), student isolation from admin permissions, `super_admin`-only audit verification, 5-attempt brute-force lockout & 15-minute expiry.
- `totp.test.ts` (2 tests): Official **RFC 6238 SHA-1 test vector** (`T=59s → 94287082`), ±1 step drift window verification, invalid/malformed code rejection.
- `auditChain.test.ts` (2 tests): SHA-256 hash-chain continuity across entries, retroactive payload tamper detection, missing-link (`prevHash`) detection.
- `studentsClasses.test.ts` (5 tests): Seeded join-code determinism, CSV import parsing with per-row errors, duplicate email/phone detection & merge preserving classes/notes, CSV export formula-injection neutralization, Gregorian/Jalali formatting.
- Phase 0 regression suites (`riskScoring.test.ts`, `repetition.test.ts`, `performanceBudget.test.ts`): 11/11 passing.

## Intentionally Not Covered in Sandbox
- Live Testcontainers PostgreSQL/Redis integration tests and Trivy container scans are configured in `.github/workflows/ci.yml` because Docker Engine is not running inside the browser preview sandbox.
- Argon2id server-side password hashing is modeled in the SQL schema (`users.password_hash`) and API specification; browser sandbox login uses a simulated staff credential step before executing the real RFC 6238 TOTP check.
