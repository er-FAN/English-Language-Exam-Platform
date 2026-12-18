# Phase 2 — SOLID & Clean Code Self-Review

- **S:** Registry/grading (`questionTypes.ts`), magic-byte sniffing (`mediaValidation.ts`), preview rendering (`StudentPreviewModal.tsx`), and authoring/table UI (`QuestionBankView.tsx`) each own one clear concern.
- **O:** Adding a new question type requires calling `registry.register(plugin)` without modifying any existing type implementation.
- **L:** Shared contract test runs against every registered plugin guaranteeing substitutability across all 13 types.
- **I:** Separate `PromptPayload`, `AnswerKeyPayload`, `StudentResponseValue`, and `StudentSafeQuestion` interfaces enforce key-free boundaries at the type level.
- **D:** `toStudentSafeQuestion` accepts an injectable `QuestionTypeRegistry`, defaulting to the standard registry while remaining cleanly testable.
