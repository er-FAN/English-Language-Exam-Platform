-- Phase 2 Migration: Question Bank, Passages, Versions (Isolated Answer Keys), Media, Tags, and Key-Free View

CREATE TABLE passages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('reading', 'listening')),
  title text NOT NULL,
  content_html_sanitized text NOT NULL DEFAULT '',
  cefr_level text NOT NULL CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  word_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('skill', 'sub_skill', 'topic', 'custom')),
  slug text NOT NULL UNIQUE,
  label_en text NOT NULL,
  label_fa text NOT NULL
);

CREATE TABLE questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type_key text NOT NULL,
  passage_id uuid REFERENCES passages(id) ON DELETE SET NULL,
  skill text NOT NULL CHECK (skill IN ('grammar', 'vocabulary', 'reading', 'listening', 'writing')),
  sub_skill text NOT NULL,
  cefr_level text NOT NULL CHECK (cefr_level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  difficulty_est numeric(4, 3) NOT NULL DEFAULT 0.500 CHECK (difficulty_est >= 0 AND difficulty_est <= 1),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'retired')),
  current_version_id uuid,
  author_id uuid REFERENCES users(id),
  normalized_stem_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_filter ON questions (status, skill, cefr_level, type_key, created_at DESC);
CREATE INDEX idx_questions_dup_hash ON questions (normalized_stem_hash);

CREATE TABLE question_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  version_num integer NOT NULL,
  prompt_payload jsonb NOT NULL,
  answer_key jsonb NOT NULL, -- ISOLATED: role_exam_api has NO SELECT privilege on this table
  explanation text NOT NULL DEFAULT '',
  scoring_mode text NOT NULL CHECK (scoring_mode IN ('auto', 'manual', 'hybrid')),
  max_score numeric(6, 2) NOT NULL CHECK (max_score > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, version_num)
);

ALTER TABLE questions
  ADD CONSTRAINT fk_questions_current_version
  FOREIGN KEY (current_version_id) REFERENCES question_versions(id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE question_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid REFERENCES questions(id) ON DELETE SET NULL,
  passage_id uuid REFERENCES passages(id) ON DELETE SET NULL,
  storage_key text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('audio/mpeg', 'audio/ogg', 'audio/wav', 'image/png', 'image/jpeg', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 26214400),
  sha256 text NOT NULL,
  max_plays integer NOT NULL DEFAULT 2 CHECK (max_plays >= 1 AND max_plays <= 5),
  duration_sec integer,
  scan_status text NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'quarantined')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE question_tags (
  question_id uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, tag_id)
);

-- Key-free student-safe projection: answer_key and explanation are strictly omitted
CREATE VIEW v_questions_student_safe AS
SELECT
  q.id AS question_id,
  q.type_key,
  q.passage_id,
  q.skill,
  q.sub_skill,
  q.cefr_level,
  qv.id AS version_id,
  qv.version_num,
  qv.prompt_payload,
  qv.scoring_mode,
  qv.max_score
FROM questions q
JOIN question_versions qv ON qv.id = q.current_version_id
WHERE q.status = 'approved';

-- Enforce strict least-privilege isolation
REVOKE ALL ON question_versions FROM role_exam_api;
REVOKE ALL ON questions FROM role_exam_api;
GRANT SELECT ON v_questions_student_safe TO role_exam_api;
GRANT SELECT ON passages, question_media TO role_exam_api;

GRANT SELECT, INSERT, UPDATE ON passages, tags, questions, question_versions, question_media, question_tags TO role_admin_api;
GRANT SELECT ON question_versions, questions TO role_worker;
