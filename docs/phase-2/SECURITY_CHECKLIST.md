# Phase 2 — Security Checklist

- [x] `question_versions.answer_key` is revoked from `role_exam_api`; student reads go strictly through `v_questions_student_safe`.
- [x] `toStudentSafeQuestion()` strips `answerKey` and `explanation` (deep-cloned via `structuredClone`) and is verified by automated contract tests across all 13 plugins.
- [x] Regex evaluation in fill-in-the-blank grading bounds input length (≤ 200 chars) and catches malformed patterns safely to avoid ReDoS/crashes.
- [x] Media upload validator inspects actual magic bytes (`PNG`/`JPEG`/`WebP`/`MP3`/`OGG`/`WAV`) + enforces 25 MB limit, rejecting disguised HTML/script files.
- [x] Passages store pre-sanitized HTML (`content_html_sanitized`); React renders text nodes safely without `dangerouslySetInnerHTML`.
- [x] Question authoring and status transitions append entries to the hash-chained audit log.
