# Phase 6 — Test Report

## Automated Unit Tests
Command: `npx --yes tsx --test src/domain/*.test.ts`

Result: **52 / 52 passing** (0 failures, 0 skipped).

### New Phase 6 Tests (`src/domain/analytics.test.ts`)
1. `computeClassStats` computes mean, median, min, max, standard deviation, and pass rate accurately across cohort percentages.
2. `analyzeItemPsychometrics` flags `negative_discrimination`, `too_easy`, `too_hard`, and `healthy` items using Upper/Lower 27% discrimination bounds.
3. `projectStudentVisibleHistory` withholds scores under `results_policy = 'never'` and pending `'after_grading'`, releasing numeric percentages only when allowed.
4. `exportItemAnalyticsCsv` neutralizes spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Type Check & Production Build
- Verified via `compile_applet` (`vite build`) and `lint_applet` (`tsc --noEmit`).

## Browser Verification
- Verified in headless Chromium via `playwright-cli` at `1440x900` (`?autostart=1`):
  - **Class & Skill Overview**: KPI strip, skill mastery bars, cohort comparison table, and CSV export control.
  - **Item Analysis (CTT)**: Psychometric table and `Needs Review Only` filter toggle.
  - **Student History**: Checked `Reza Moradi` (`Withheld by policy`, no leaked score or chart) and `Sara Ahmadi` (inline SVG progression chart with released percentage scores).
  - **Console**: Verified 0 errors and 0 warnings.
