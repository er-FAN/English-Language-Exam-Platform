-- Phase 6: Analytics Views & Student History Isolation
-- Reversible companion: 0006_down.sql
-- Security invariants:
--   1. Student history view NEVER exposes unpublished scores when results_policy = 'never'
--      or when manual grading is still pending under 'after_grading'.
--   2. role_exam_api reads strictly the current student's own history via transaction-local RLS.

BEGIN;

CREATE OR REPLACE VIEW v_student_attempt_history AS
SELECT
  a.id AS attempt_id,
  a.student_id,
  a.exam_id,
  e.title AS exam_title,
  a.variant_label,
  a.status,
  a.started_at_server,
  a.submitted_at_server,
  e.results_policy,
  CASE
    WHEN e.results_policy = 'never' THEN NULL
    WHEN e.results_policy = 'after_grading' AND a.pending_manual_review THEN NULL
    ELSE a.auto_score
  END AS visible_score,
  CASE
    WHEN e.results_policy = 'never' THEN NULL
    WHEN e.results_policy = 'after_grading' AND a.pending_manual_review THEN NULL
    ELSE a.max_score
  END AS visible_max_score,
  CASE
    WHEN e.results_policy = 'never' THEN 'withheld'
    WHEN e.results_policy = 'after_grading' AND a.pending_manual_review THEN 'pending_grading'
    ELSE 'released'
  END AS result_visibility
FROM attempts a
JOIN exams e ON e.id = a.exam_id;

CREATE OR REPLACE VIEW v_item_analytics AS
SELECT
  aa.question_id,
  COUNT(*)::integer AS response_count,
  ROUND(AVG(aa.audio_plays_used)::numeric, 2) AS avg_audio_plays
FROM attempt_answers aa
GROUP BY aa.question_id;

REVOKE ALL ON v_student_attempt_history, v_item_analytics FROM PUBLIC;
GRANT SELECT ON v_student_attempt_history, v_item_analytics TO role_admin_api;
GRANT SELECT ON v_student_attempt_history TO role_exam_api;

COMMIT;
