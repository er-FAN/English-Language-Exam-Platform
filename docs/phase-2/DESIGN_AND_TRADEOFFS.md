# Phase 2 — Design Decisions & Trade-Offs

For Phase 2 we built an Open/Closed **`QuestionTypeRegistry`** hosting all 13 English exam question plugins (`mcq_single`, `mcq_multi`, `tfng`, `fill_blank`, `cloze`, `word_formation`, `error_correction`, `matching`, `ordering`, `reading_group`, `listening_group`, `short_answer`, `writing_essay`), keeping `speaking` explicitly out of scope (no microphone permissions). We paired it with a normalized PostgreSQL migration (`0002_phase2_question_bank_media.sql` + `0002_down.sql`) isolating `question_versions.answer_key` from `role_exam_api` behind the `v_questions_student_safe` view, a magic-byte media upload validator, QTI-lite JSON export, duplicate stem detection, bulk tagging, and a live key-free "Preview as Student" modal.

**Key Trade-Offs:**
- Using an in-process plugin registry with shared grading helpers (`gradeTextSingle`, `gradeMap`, bounded Levenshtein distance) removes code duplication while ensuring every new question type registers without altering existing types.
- Listening preview synthesizes an offline Web Audio chime so play-count limits (`maxAudioPlays`, `noSeek`) can be tested reliably without bundling large audio binaries or relying on external media URLs.
