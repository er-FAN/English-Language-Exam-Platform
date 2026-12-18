-- Phase 4: Exam Attempts, Autosave Deltas, Monthly-Partitioned Telemetry & Idempotency Pipeline
-- Reversible companion: 0004_down.sql
-- Security & performance invariants:
--   1. attempt_telemetry_events is RANGE-partitioned by month for fast retention pruning.
--   2. idempotency_keys guarantees at-most-once autosave & telemetry batch ingestion.
--   3. Raw keystrokes, pasted text, camera, mic, and screen-recording blobs are NEVER stored.
--   4. role_exam_api accesses ONLY the owning student's attempt via transaction-local RLS.

BEGIN;

DO $$ BEGIN
  CREATE TYPE attempt_status AS ENUM ('preparing', 'in_progress', 'submitted', 'expired_submitted', 'flagged_review');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS attempts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
  student_id             UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  variant_label          TEXT NOT NULL CHECK (variant_label IN ('A', 'B', 'C')),
  attempt_number         INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number BETWEEN 1 AND 10),
  status                 attempt_status NOT NULL DEFAULT 'in_progress',
  bundle_sha256          CHAR(64) NOT NULL CHECK (bundle_sha256 ~ '^[0-9a-f]{64}$'),
  started_at_server      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at_server      TIMESTAMPTZ NOT NULL,
  submitted_at_server    TIMESTAMPTZ,
  last_heartbeat_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  device_class           TEXT NOT NULL DEFAULT 'desktop' CHECK (device_class IN ('desktop', 'mobile')),
  auto_score             NUMERIC(8,2),
  max_score              NUMERIC(8,2),
  pending_manual_review  BOOLEAN NOT NULL DEFAULT FALSE,
  CHECK (expires_at_server > started_at_server),
  UNIQUE (exam_id, student_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_attempts_exam_status ON attempts (exam_id, status);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts (student_id, started_at_server DESC);

CREATE TABLE IF NOT EXISTS attempt_answers (
  attempt_id             UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id            UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  response_json          JSONB NOT NULL,
  client_revision        INTEGER NOT NULL CHECK (client_revision >= 1),
  audio_plays_used       INTEGER NOT NULL DEFAULT 0 CHECK (audio_plays_used BETWEEN 0 AND 10),
  saved_at_server        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key                    TEXT PRIMARY KEY CHECK (char_length(key) BETWEEN 8 AND 160),
  scope                  TEXT NOT NULL CHECK (scope IN ('autosave', 'telemetry', 'submit')),
  attempt_id             UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at             TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days')
);

CREATE INDEX IF NOT EXISTS idx_idempotency_expiry ON idempotency_keys (expires_at);

-- Monthly partitioned telemetry table (zero raw keystrokes; aggregated signals & typing stats only).
CREATE TABLE IF NOT EXISTS attempt_telemetry_events (
  id                     BIGINT GENERATED ALWAYS AS IDENTITY,
  attempt_id             UUID NOT NULL,
  event_type             TEXT NOT NULL CHECK (event_type IN (
                           'tab_switch', 'window_blur', 'copy_attempt', 'paste_burst',
                           'fullscreen_exit', 'devtools_heuristic', 'audio_play', 'typing_stats',
                           'offline_gap'
                         )),
  occurred_at_server     TIMESTAMPTZ NOT NULL DEFAULT now(),
  payload_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (id, occurred_at_server)
) PARTITION BY RANGE (occurred_at_server);

CREATE TABLE IF NOT EXISTS attempt_telemetry_events_2026_12
  PARTITION OF attempt_telemetry_events
  FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');

CREATE TABLE IF NOT EXISTS attempt_telemetry_events_2027_01
  PARTITION OF attempt_telemetry_events
  FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');

CREATE INDEX IF NOT EXISTS idx_telemetry_attempt_time
  ON attempt_telemetry_events (attempt_id, occurred_at_server DESC);

ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt_telemetry_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON attempts, attempt_answers TO role_exam_api;
GRANT SELECT, INSERT ON idempotency_keys, attempt_telemetry_events TO role_exam_api;
GRANT SELECT, UPDATE ON attempts TO role_worker;
GRANT SELECT ON attempt_answers, attempt_telemetry_events TO role_worker;
GRANT SELECT, UPDATE ON attempts TO role_admin_api;
GRANT SELECT ON attempt_answers, attempt_telemetry_events TO role_admin_api;

CREATE POLICY exam_api_own_attempts ON attempts TO role_exam_api
  USING (student_id::text = current_setting('app.current_student_id', TRUE))
  WITH CHECK (student_id::text = current_setting('app.current_student_id', TRUE));

CREATE POLICY exam_api_own_answers ON attempt_answers TO role_exam_api
  USING (EXISTS (
    SELECT 1 FROM attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.student_id::text = current_setting('app.current_student_id', TRUE)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.student_id::text = current_setting('app.current_student_id', TRUE)
  ));

CREATE POLICY admin_read_attempts ON attempts FOR SELECT TO role_admin_api USING (TRUE);
CREATE POLICY admin_read_answers ON attempt_answers FOR SELECT TO role_admin_api USING (TRUE);
CREATE POLICY admin_read_telemetry ON attempt_telemetry_events FOR SELECT TO role_admin_api USING (TRUE);

COMMIT;
