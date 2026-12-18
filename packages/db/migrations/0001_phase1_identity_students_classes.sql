-- Phase 1 Migration: Identity, RBAC, 2FA, Students, Classes, Membership Requests, Hash-Chained Audit Log
-- Least-privilege PostgreSQL roles isolate Exam API, Admin API, and Workers.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Least-privilege roles (idempotent creation)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_exam_api') THEN
    CREATE ROLE role_exam_api NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_admin_api') THEN
    CREATE ROLE role_admin_api NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_worker') THEN
    CREATE ROLE role_worker NOINHERIT;
  END IF;
END$$;

-- 2. Roles & Users
CREATE TABLE roles (
  id smallserial PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK (code IN ('super_admin','admin','author','grader','proctor','student')),
  label_en text NOT NULL,
  label_fa text NOT NULL
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  phone text UNIQUE,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  totp_secret_enc bytea,
  mfa_enabled boolean NOT NULL DEFAULT false,
  locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en','fa')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','merged')),
  merged_into_id uuid REFERENCES users(id),
  notes text NOT NULL DEFAULT '',
  failed_login_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE INDEX idx_users_status_created ON users (status, created_at DESC, id DESC);
CREATE INDEX idx_users_email_lower ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id smallint NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

-- 3. Classes, Memberships & Join Requests
CREATE TABLE classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  join_code text NOT NULL UNIQUE,
  cefr_target text NOT NULL CHECK (cefr_target IN ('A1','A2','B1','B2','C1','C2')),
  auto_approve boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE class_memberships (
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);

CREATE TABLE class_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, user_id, status)
);

CREATE INDEX idx_join_requests_pending ON class_join_requests (status, created_at DESC) WHERE status = 'pending';

-- 4. Append-only SHA-256 hash-chained audit logs
CREATE TABLE audit_logs (
  seq bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before_json jsonb,
  after_json jsonb,
  reason text NOT NULL DEFAULT '',
  prev_hash text NOT NULL,
  entry_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, seq DESC);

-- Prevent UPDATE/DELETE on audit_logs even by super-users accidentally
CREATE OR REPLACE FUNCTION forbid_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_mutation();

-- 5. Grants & Row-Level Security
GRANT SELECT, INSERT, UPDATE ON users, user_roles, classes, class_memberships, class_join_requests TO role_admin_api;
GRANT SELECT ON roles TO role_admin_api, role_exam_api;
GRANT SELECT, INSERT ON audit_logs TO role_admin_api;
REVOKE UPDATE, DELETE ON audit_logs FROM role_admin_api;

GRANT SELECT ON classes, class_memberships, class_join_requests TO role_exam_api;
GRANT INSERT ON class_join_requests TO role_exam_api;

ALTER TABLE class_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY memberships_self_read ON class_memberships
  FOR SELECT TO role_exam_api
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

ALTER TABLE class_join_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY join_requests_self_read ON class_join_requests
  FOR SELECT TO role_exam_api
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
