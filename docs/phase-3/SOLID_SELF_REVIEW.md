# Phase 3 — SOLID & Clean Code Self-Review

- **Single Responsibility:** `examBuilder.ts` handles blueprints, variants, and assignment overrides; `personalLinks.ts` isolates Web Crypto token generation, hashing, lockout, and device binding; `PersonalLinksPanel.tsx` and `ExamBuilderView.tsx` remain thin UI shells.
- **Open/Closed & Reuse:** Reuses `src/domain/repetition.ts` (`applyCrossExamCooldown`, `solveConstrainedShuffle`) and `QuestionTypeRegistry` metadata without duplicating shuffle or validation logic.
- **Dependency Inversion:** Pure functions accept explicit `nowIso`, `bank`, `exposures`, and `records`, enabling deterministic `node:test` verification without database or clock flakiness.
- **Clean Boundaries:** Database migrations mirror domain invariants with `CHECK` constraints, `UNIQUE` indexes, and RLS policies (`role_exam_api` has zero direct access to `personal_exam_links`).
