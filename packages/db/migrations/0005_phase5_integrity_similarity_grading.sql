-- Phase 5: Cross-Student Similarity Jobs, Integrity Cases & Manual Rubric Grading
-- Reversible companion: 0005_down.sql
-- Security invariants:
--   1. role_exam_api has ZERO access to similarity_matches, integrity_cases, or grading_rubric_scores.
--   2. Every resolved integrity case MUST carry a non-empty human rationale (CHECK constraint).
--   3. Automatic failure is disallowed by schema and workflow; humans make every final decision.

BEGIN;

DO $$ BEGIN
  CREATE TYPE integrity_case_status AS ENUM (
    'open', 'in_review', 'dismissed', 'confirmed_minor', 'confirmed_major', 'reexam_required'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS similarity_matches (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id            UUID REFERENCES questions(id) ON DELETE SET NULL,
  attempt_a_id           UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  attempt_b_id           UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  method                 TEXT NOT NULL CHECK (method IN ('word_shingle_jaccard', 'shared_wrong_answers')),
  score                  NUMERIC(4,3) NOT NULL CHECK (score BETWEEN 0 AND 1),
  shared_tokens_count    INTEGER NOT NULL DEFAULT 0 CHECK (shared_tokens_count >= 0),
  details_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (attempt_a_id < attempt_b_id)
);

CREATE INDEX IF NOT EXISTS idx_similarity_exam_score ON similarity_matches (exam_id, score DESC);

CREATE TABLE IF NOT EXISTS integrity_cases (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id             UUID NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id             UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  risk_score             NUMERIC(5,1) NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  risk_level             TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  status                 integrity_case_status NOT NULL DEFAULT 'open',
  breakdown_json         JSONB NOT NULL DEFAULT '[]'::jsonb,
  decided_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  decision_reason        TEXT NOT NULL DEFAULT '',
  decided_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status IN ('open', 'in_review') OR char_length(trim(decision_reason)) >= 8)
);

CREATE INDEX IF NOT EXISTS idx_integrity_cases_status ON integrity_cases (status, risk_score DESC);

CREATE TABLE IF NOT EXISTS grading_rubric_scores (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id             UUID NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id            UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  grader_id              UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  criterion_scores_json  JSONB NOT NULL,
  total_score            NUMERIC(6,2) NOT NULL CHECK (total_score >= 0),
  max_score              NUMERIC(6,2) NOT NULL CHECK (max_score > 0),
  feedback               TEXT NOT NULL DEFAULT '',
  blind_mode_used        BOOLEAN NOT NULL DEFAULT TRUE,
  graded_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (total_score <= max_score),
  UNIQUE (attempt_id, question_id, grader_id)
);

CREATE INDEX IF NOT EXISTS idx_grading_attempt ON grading_rubric_scores (attempt_id, question_id);

ALTER TABLE similarity_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrity_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE grading_rubric_scores ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON similarity_matches, integrity_cases, grading_rubric_scores FROM PUBLIC;
REVOKE ALL ON similarity_matches, integrity_cases, grading_rubric_scores FROM role_exam_api;

GRANT SELECT, INSERT, UPDATE ON integrity_cases TO role_admin_api;
GRANT SELECT, INSERT ON similarity_matches TO role_worker;
GRANT SELECT ON similarity_matches TO role_admin_api;
GRANT SELECT, INSERT, UPDATE ON grading_rubric_scores TO role_admin_api;

CREATE POLICY admin_all_integrity ON integrity_cases TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_read_similarity ON similarity_matches FOR SELECT TO role_admin_api USING (TRUE);
CREATE POLICY worker_insert_similarity ON similarity_matches FOR INSERT TO role_worker WITH CHECK (TRUE);
CREATE POLICY admin_all_grading ON grading_rubric_scores TO role_admin_api USING (TRUE) WITH CHECK (TRUE);

COMMIT;
