# Phase 5 — Security Checklist

- [x] **Least-Privilege DB Access:** `REVOKE ALL ON similarity_matches, integrity_cases, grading_rubric_scores FROM PUBLIC, role_exam_api;`
- [x] **Mandatory Audit Rationale:** PostgreSQL `CHECK` constraint and domain guard block closing any integrity case without a human explanation (`>= 8` chars).
- [x] **No Auto-Disqualification:** Humans decide every integrity case outcome.
- [x] **Double-Blind Anonymization:** Toggle prevents unconscious grader bias by rendering blind aliases (`Candidate #A4`).
- [x] **Score Bounds Checking:** `computeRubricTotal` clamps every criterion into `[0, maxPoints]`; DB `CHECK (total_score <= max_score)` enforces server-side bounds.
