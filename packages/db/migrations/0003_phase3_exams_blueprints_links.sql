-- Phase 3: Exam Builder, Blueprints, Assignments, Overrides, Repetition History & Personal Links
-- Reversible companion: 0003_down.sql
-- Security invariants:
--   1. personal_exam_links stores ONLY SHA-256 token_hash (256-bit random token returned once on create).
--   2. Optional PIN/birth-year challenge stores salted SHA-256 hash (pin_hash), never plaintext.
--   3. role_exam_api cannot read or list personal_exam_links or exam draft policies directly;
--      token lookup executes through a dedicated SECURITY DEFINER function or admin/service boundary.

BEGIN;

DO $$ BEGIN
  CREATE TYPE exam_status AS ENUM ('draft', 'scheduled', 'published', 'closed', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE nav_policy AS ENUM ('free', 'forward_only');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE results_policy AS ENUM ('immediate', 'after_grading', 'never');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE cooldown_fallback AS ENUM ('warn_admin', 'oldest_seen_first', 'relax_rule');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE link_status AS ENUM ('active', 'revoked', 'expired', 'consumed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS exams (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title                  TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  description            TEXT NOT NULL DEFAULT '',
  status                 exam_status NOT NULL DEFAULT 'draft',
  starts_at              TIMESTAMPTZ NOT NULL,
  ends_at                TIMESTAMPTZ NOT NULL,
  duration_minutes       INTEGER NOT NULL CHECK (duration_minutes BETWEEN 5 AND 360),
  attempts_allowed       INTEGER NOT NULL DEFAULT 1 CHECK (attempts_allowed BETWEEN 1 AND 5),
  shuffle_questions      BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options        BOOLEAN NOT NULL DEFAULT TRUE,
  navigation_policy      nav_policy NOT NULL DEFAULT 'free',
  results_policy         results_policy NOT NULL DEFAULT 'after_grading',
  integrity_policy       JSONB NOT NULL DEFAULT '{"cameraRequired":false,"micRequired":false,"flagTabSwitches":true,"flagPasteBurst":true,"riskReviewThreshold":30}'::jsonb,
  cooldown_days          INTEGER NOT NULL DEFAULT 30 CHECK (cooldown_days BETWEEN 0 AND 365),
  cooldown_exams         INTEGER NOT NULL DEFAULT 2 CHECK (cooldown_exams BETWEEN 0 AND 20),
  cooldown_fallback      cooldown_fallback NOT NULL DEFAULT 'warn_admin',
  adjacency_rules        JSONB NOT NULL DEFAULT '{"noConsecutiveSkill":true,"noConsecutiveSubSkill":true,"noConsecutiveType":true,"noConsecutivePassage":true}'::jsonb,
  variant_base_seed      BIGINT NOT NULL DEFAULT 20261218,
  created_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS exam_sections (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  sort_order             INTEGER NOT NULL CHECK (sort_order >= 0),
  title                  TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  instructions           TEXT NOT NULL DEFAULT '',
  time_limit_minutes     INTEGER CHECK (time_limit_minutes IS NULL OR time_limit_minutes BETWEEN 1 AND 240),
  UNIQUE (exam_id, sort_order)
);

CREATE TABLE IF NOT EXISTS exam_blueprint_rules (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id             UUID NOT NULL REFERENCES exam_sections(id) ON DELETE CASCADE,
  skill                  TEXT NOT NULL,
  cefr                   TEXT NOT NULL CHECK (cefr IN ('A2', 'B1', 'B2', 'C1')),
  type_key               TEXT,
  count                  INTEGER NOT NULL CHECK (count BETWEEN 1 AND 100),
  points_per_item        NUMERIC(6,2) NOT NULL DEFAULT 2.00 CHECK (points_per_item > 0)
);

CREATE TABLE IF NOT EXISTS exam_variants (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  variant_label          TEXT NOT NULL CHECK (variant_label IN ('A', 'B', 'C')),
  seed                   BIGINT NOT NULL,
  question_ids           UUID[] NOT NULL,
  mean_difficulty        NUMERIC(4,3) NOT NULL CHECK (mean_difficulty BETWEEN 0 AND 1),
  satisfiable            BOOLEAN NOT NULL DEFAULT TRUE,
  warnings               JSONB NOT NULL DEFAULT '[]'::jsonb,
  generated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (exam_id, variant_label)
);

CREATE TABLE IF NOT EXISTS exam_assignments (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  class_id               UUID REFERENCES classes(id) ON DELETE CASCADE,
  student_id             UUID REFERENCES students(id) ON DELETE CASCADE,
  extra_time_minutes     INTEGER NOT NULL DEFAULT 0 CHECK (extra_time_minutes BETWEEN 0 AND 180),
  extra_attempts         INTEGER NOT NULL DEFAULT 0 CHECK (extra_attempts BETWEEN 0 AND 3),
  accommodations         TEXT NOT NULL DEFAULT '',
  assigned_by            UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((class_id IS NOT NULL) <> (student_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_exam_assignments_exam ON exam_assignments (exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_assignments_student ON exam_assignments (student_id) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_assignments_class ON exam_assignments (class_id) WHERE class_id IS NOT NULL;

-- Historical exposure log powering cross-exam repetition cooldown queries.
CREATE TABLE IF NOT EXISTS student_question_exposure (
  student_id             UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  question_id            UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  exposed_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, question_id, exam_id)
);

CREATE INDEX IF NOT EXISTS idx_exposure_student_time ON student_question_exposure (student_id, exposed_at DESC);

-- Personal single-use/bounded-window exam links: SHA-256 hash ONLY.
CREATE TABLE IF NOT EXISTS personal_exam_links (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id                UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id             UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  token_hash             CHAR(64) NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  token_hint             TEXT NOT NULL CHECK (char_length(token_hint) <= 12),
  status                 link_status NOT NULL DEFAULT 'active',
  valid_from             TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at             TIMESTAMPTZ NOT NULL,
  single_device_binding  BOOLEAN NOT NULL DEFAULT TRUE,
  bound_device_hash      CHAR(64) CHECK (bound_device_hash IS NULL OR bound_device_hash ~ '^[0-9a-f]{64}$'),
  require_pin            BOOLEAN NOT NULL DEFAULT FALSE,
  pin_salt               TEXT,
  pin_hash               CHAR(64) CHECK (pin_hash IS NULL OR pin_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts        INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until           TIMESTAMPTZ,
  multi_device_alerts    INTEGER NOT NULL DEFAULT 0 CHECK (multi_device_alerts >= 0),
  last_used_at           TIMESTAMPTZ,
  revoked_at             TIMESTAMPTZ,
  revoked_reason         TEXT,
  created_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expires_at > valid_from),
  CHECK (NOT require_pin OR (pin_salt IS NOT NULL AND pin_hash IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_personal_links_exam_status ON personal_exam_links (exam_id, status);
CREATE INDEX IF NOT EXISTS idx_personal_links_student ON personal_exam_links (student_id);

-- Row-Level Security & least-privilege grants
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_blueprint_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_exam_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_question_exposure ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON personal_exam_links FROM PUBLIC;
REVOKE ALL ON personal_exam_links FROM role_exam_api;

GRANT SELECT, INSERT, UPDATE, DELETE ON exams, exam_sections, exam_blueprint_rules, exam_variants, exam_assignments, personal_exam_links TO role_admin_api;
GRANT SELECT, INSERT ON student_question_exposure TO role_exam_api, role_worker;
GRANT SELECT ON exams, exam_sections, exam_variants, exam_assignments TO role_exam_api;

CREATE POLICY admin_all_exams ON exams TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all_sections ON exam_sections TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all_rules ON exam_blueprint_rules TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all_variants ON exam_variants TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all_assignments ON exam_assignments TO role_admin_api USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY admin_all_links ON personal_exam_links TO role_admin_api USING (TRUE) WITH CHECK (TRUE);

CREATE POLICY exam_api_published_exams ON exams FOR SELECT TO role_exam_api
  USING (status IN ('scheduled', 'published'));
CREATE POLICY exam_api_assigned_only ON exam_assignments FOR SELECT TO role_exam_api
  USING (student_id::text = current_setting('app.current_student_id', TRUE));

COMMIT;
