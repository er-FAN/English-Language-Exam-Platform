-- Deterministic Phase 3 seed data (idempotent)
-- Uses ON CONFLICT DO NOTHING so repeated seeding is safe.

BEGIN;

INSERT INTO exams (
  id, title, description, status, starts_at, ends_at,
  duration_minutes, attempts_allowed, shuffle_questions, shuffle_options,
  navigation_policy, results_policy, cooldown_days, cooldown_exams,
  cooldown_fallback, variant_base_seed
)
VALUES (
  '00000000-0000-4000-8000-000000003001',
  'IELTS B1-B2 Mid-Term Assessment',
  'Balanced grammar, vocabulary, reading, listening, and writing checkpoint.',
  'scheduled',
  '2026-12-20T06:00:00Z',
  '2026-12-22T18:00:00Z',
  60, 1, TRUE, TRUE,
  'free', 'after_grading', 30, 2,
  'oldest_seen_first', 20261218
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO exam_sections (id, exam_id, sort_order, title, instructions, time_limit_minutes)
VALUES
  ('00000000-0000-4000-8000-000000003101', '00000000-0000-4000-8000-000000003001', 0, 'Core Language & Comprehension', 'Answer all objective items before moving to Writing.', 40),
  ('00000000-0000-4000-8000-000000003102', '00000000-0000-4000-8000-000000003001', 1, 'Structured Writing', 'Write a coherent argument responding to the prompt.', 20)
ON CONFLICT (id) DO NOTHING;

INSERT INTO exam_blueprint_rules (id, section_id, skill, cefr, type_key, count, points_per_item)
VALUES
  ('00000000-0000-4000-8000-000000003201', '00000000-0000-4000-8000-000000003101', 'grammar', 'B1', NULL, 2, 2.00),
  ('00000000-0000-4000-8000-000000003202', '00000000-0000-4000-8000-000000003101', 'vocabulary', 'B2', NULL, 2, 2.00),
  ('00000000-0000-4000-8000-000000003203', '00000000-0000-4000-8000-000000003101', 'reading', 'B2', 'reading_group', 1, 4.00),
  ('00000000-0000-4000-8000-000000003204', '00000000-0000-4000-8000-000000003102', 'writing', 'C1', 'writing_essay', 1, 10.00)
ON CONFLICT (id) DO NOTHING;

-- Note: No raw personal link tokens are seeded in SQL. Tokens are generated via Web Crypto CSPRNG
-- and stored exclusively as SHA-256 hashes at issuance time.

COMMIT;
