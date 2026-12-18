# Phase 3 — Test Report

## Executed Tests (`npx --yes tsx --test src/domain/*.test.ts`)
- **Exam Builder (`examBuilder.test.ts`):**
  - Validates scheduling window ordering, duration bounds, and empty sections/rules.
  - Verifies deterministic A/B/C variant generation from the same seed and difficulty spread computation.
  - Verifies cross-exam cooldown exclusion (`Q-101` excluded) and explicit `warn_admin` pool-exhaustion reporting.
  - Verifies class + individual student override resolution (highest extra time and extra attempts win).
- **Personal Links (`personalLinks.test.ts`):**
  - Confirms 256-bit base64url token entropy (`>= 43` chars) and proves stored records contain **no raw token or plaintext PIN**.
  - Verifies first-device binding, second-device `DEVICE_MISMATCH_ALERT`, 5-attempt / 15-minute PIN lockout, lockout rejection even with correct PIN, immediate revocation blocking, and validity window boundaries (`NOT_YET_VALID` / `EXPIRED`).
- **Regression Suites:** All Phase 0, Phase 1, and Phase 2 tests remain passing (**38/38 total, 0 failed**).
