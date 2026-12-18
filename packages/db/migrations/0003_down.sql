-- Reversible rollback for Phase 3 (0003_phase3_exams_blueprints_links.sql)
BEGIN;

DROP POLICY IF EXISTS exam_api_assigned_only ON exam_assignments;
DROP POLICY IF EXISTS exam_api_published_exams ON exams;
DROP POLICY IF EXISTS admin_all_links ON personal_exam_links;
DROP POLICY IF EXISTS admin_all_assignments ON exam_assignments;
DROP POLICY IF EXISTS admin_all_variants ON exam_variants;
DROP POLICY IF EXISTS admin_all_rules ON exam_blueprint_rules;
DROP POLICY IF EXISTS admin_all_sections ON exam_sections;
DROP POLICY IF EXISTS admin_all_exams ON exams;

DROP TABLE IF EXISTS personal_exam_links;
DROP TABLE IF EXISTS student_question_exposure;
DROP TABLE IF EXISTS exam_assignments;
DROP TABLE IF EXISTS exam_variants;
DROP TABLE IF EXISTS exam_blueprint_rules;
DROP TABLE IF EXISTS exam_sections;
DROP TABLE IF EXISTS exams;

DROP TYPE IF EXISTS link_status;
DROP TYPE IF EXISTS cooldown_fallback;
DROP TYPE IF EXISTS results_policy;
DROP TYPE IF EXISTS nav_policy;
DROP TYPE IF EXISTS exam_status;

COMMIT;
