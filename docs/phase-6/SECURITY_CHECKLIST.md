# Phase 6 — Security Checklist

- [x] **No score leakage on withheld exams**: Both SQL view `v_student_attempt_history` and `projectStudentVisibleHistory()` return `null` scores when `results_policy = 'never'` or when `results_policy = 'after_grading'` with `pending_manual_review = true`.
- [x] **Role separation on analytics**: `v_item_analytics` is restricted away from `role_exam_api` so students cannot infer item difficulty or bank health from exam delivery endpoints.
- [x] **CSV formula injection defense**: `exportItemAnalyticsCsv()` prefixes dangerous leading characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'` and RFC 4180 escapes double quotes.
- [x] **No raw HTML / unsafe SVG injection**: Inline progression chart uses declarative React SVG elements with escaped text nodes only.
- [x] **BiDi safety**: Numeric percentages, ratios, IDs, and SVG labels explicitly apply `dir="ltr"` to prevent sign/slash reordering in RTL Persian mode.
- [x] **No secrets or client API keys**: Pure deterministic client computation with zero external CDN or network dependencies.
