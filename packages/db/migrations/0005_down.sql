-- Reversible rollback for Phase 5 (0005_phase5_integrity_similarity_grading.sql)
BEGIN;

DROP POLICY IF EXISTS admin_all_grading ON grading_rubric_scores;
DROP POLICY IF EXISTS worker_insert_similarity ON similarity_matches;
DROP POLICY IF EXISTS admin_read_similarity ON similarity_matches;
DROP POLICY IF EXISTS admin_all_integrity ON integrity_cases;

DROP TABLE IF EXISTS grading_rubric_scores;
DROP TABLE IF EXISTS integrity_cases;
DROP TABLE IF EXISTS similarity_matches;

DROP TYPE IF EXISTS integrity_case_status;

COMMIT;
