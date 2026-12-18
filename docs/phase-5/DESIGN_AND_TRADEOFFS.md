# Phase 5 — Design Decisions & Trade-offs

1. **Deterministic Similarity Detection (`similarity.ts`):** Uses word 3-gram shingling + Jaccard overlap on responses `>= 8` words plus shared wrong-answer correlation on objective items. Avoids opaque black-box ML scores and prevents short boilerplate false positives.
2. **Human-Only Integrity Decisions (`integrityCases.ts`):** Every terminal case status (`dismissed`, `confirmed_minor`, `confirmed_major`, `reexam_required`) requires a written rationale (`>= 8` chars) both in the domain layer and in PostgreSQL (`CHECK` constraint). Auto-fail remains disabled.
3. **Double-Blind Rubric Grading (`manualGrading.ts`):** Masks candidate names with anonymized aliases (`Candidate #A4`) during review, clamps every criterion score to `[0, maxPoints]`, and flags inter-rater disagreement when `|primary - second| >= 2.0`.
