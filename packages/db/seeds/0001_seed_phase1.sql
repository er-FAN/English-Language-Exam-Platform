-- Phase 1 Seed Data (passwords MUST be generated via Argon2id at bootstrap; placeholders represent hashed digests)
INSERT INTO roles (code, label_en, label_fa) VALUES
  ('super_admin', 'Super Admin', 'مدیر کل'),
  ('admin', 'Administrator', 'مدیر سیستم'),
  ('author', 'Question Author', 'طراح سوال'),
  ('grader', 'Grader', 'مصحح'),
  ('proctor', 'Proctor', 'مراقب'),
  ('student', 'Student', 'داوطلب')
ON CONFLICT (code) DO NOTHING;

INSERT INTO classes (id, name, join_code, cefr_target, auto_approve) VALUES
  ('10000000-0000-4000-8000-000000000001', 'IELTS Academic Cohort A', 'IELTS-24A', 'B2', false),
  ('10000000-0000-4000-8000-000000000002', 'General English Foundations', 'GEN-11B', 'B1', true)
ON CONFLICT (join_code) DO NOTHING;
