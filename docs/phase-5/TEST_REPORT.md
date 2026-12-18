# Phase 5 — Test Report

## Executed Tests (`npx --yes tsx --test src/domain/*.test.ts`)
- **Similarity Engine:** Detects high 3-gram Jaccard overlap on long essays, skips short boilerplate (`< 8` words), and calculates shared wrong-answer correlation accurately.
- **Integrity Case Workflow:** Rejects terminal decisions with short/missing rationales and saves valid decisions with reviewer email and timestamp.
- **Manual Grading Center:** Clamps out-of-range rubric scores, flags inter-rater delta `>= 2.0` for adjudication, and switches between real names and blind aliases cleanly.
- **Regression Suites:** **48/48 tests passing, 0 failed**.
