# Phase 7 — Test Report

## Automated Unit Tests
Command: `npx --yes tsx --test src/domain/*.test.ts`

Result: **56 / 56 passing** (0 failures, 0 skipped).

### New Phase 7 Tests (`src/domain/aiAgentLayer.test.ts`)
1. `redactPii` masks email addresses, phone/ID numbers, and Bearer tokens before provider calls and log writes.
2. `invokeAiAgent` enforces feature toggles (`blocked_disabled`), deterministic cache hits (`cacheHit: true`), and human confirmation (`confirmAiLogEntry`).
3. `invokeAiAgent` enforces token/USD budget caps (`blocked_budget`) and degrades gracefully after bounded retries (`status: 'degraded'`, `attemptsUsed: 3`).
4. `evaluateLoadTestThresholds` checks `p95 < 500 ms`, `p99 < 1200 ms`, and `errorRate < 0.1%`.

## Type Check & Production Build
- Verified via `compile_applet` (`vite build`) and `lint_applet` (`tsc --noEmit`).

## Browser Verification
- Verified in headless Chromium via `playwright-cli` at `1440x900` (`?autostart=1`):
  - **AI Agents & Registry**: Ran `writing_scoring_suggestion` twice (confirming `[REDACTED_EMAIL]` PII redaction, `cache MISS` then `cache HIT`), clicked `Confirm Suggestion` (`Yes (admin@lexicon.edu)`), and confirmed the identical cached input still served safely when switching the adapter to `Simulate Outage` (while uncached retry exhaustion to `status: 'degraded'` with `attemptsUsed: 3` is verified in `aiAgentLayer.test.ts`).
  - **Prompt Templates & Logs**: Confirmed versioned templates (`v1` retired, `v2` active) and redacted log rows.
  - **Load Tests & Observability**: Verified k6 SLO threshold checker (`PASS` at `800 VUs`), Honesty Clause banner, Prometheus alerts, and Grafana/backup paths.
  - **Console**: Verified 0 errors and 0 warnings.
