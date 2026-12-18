-- Reversible rollback for 0002_phase2_question_bank_media.sql
DROP VIEW IF EXISTS v_questions_student_safe;
ALTER TABLE IF EXISTS questions DROP CONSTRAINT IF EXISTS fk_questions_current_version;
DROP TABLE IF EXISTS question_tags;
DROP TABLE IF EXISTS question_media;
DROP TABLE IF EXISTS question_versions;
DROP TABLE IF EXISTS questions;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS passages;
