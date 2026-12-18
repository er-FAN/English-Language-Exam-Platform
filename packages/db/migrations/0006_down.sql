-- Reversible rollback for Phase 6 (0006_phase6_analytics_and_history.sql)
BEGIN;
DROP VIEW IF EXISTS v_item_analytics;
DROP VIEW IF EXISTS v_student_attempt_history;
COMMIT;
