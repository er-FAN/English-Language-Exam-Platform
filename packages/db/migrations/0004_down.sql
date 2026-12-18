-- Reversible rollback for Phase 4 (0004_phase4_attempts_autosave_telemetry.sql)
BEGIN;

DROP POLICY IF EXISTS admin_read_telemetry ON attempt_telemetry_events;
DROP POLICY IF EXISTS admin_read_answers ON attempt_answers;
DROP POLICY IF EXISTS admin_read_attempts ON attempts;
DROP POLICY IF EXISTS exam_api_own_answers ON attempt_answers;
DROP POLICY IF EXISTS exam_api_own_attempts ON attempts;

DROP TABLE IF EXISTS attempt_telemetry_events_2027_01;
DROP TABLE IF EXISTS attempt_telemetry_events_2026_12;
DROP TABLE IF EXISTS attempt_telemetry_events;
DROP TABLE IF EXISTS idempotency_keys;
DROP TABLE IF EXISTS attempt_answers;
DROP TABLE IF EXISTS attempts;

DROP TYPE IF EXISTS attempt_status;

COMMIT;
