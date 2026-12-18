# Phase 0 — Entity-Relationship Diagram & Data Model

## 1. Core ERD (Mermaid)

```mermaid
erDiagram
  roles ||--o{ user_roles : grants
  users ||--o{ user_roles : has
  users ||--o{ class_memberships : joins
  classes ||--o{ class_memberships : contains
  classes ||--o{ class_join_requests : receives
  users ||--o{ class_join_requests : submits

  passages ||--o{ questions : groups
  questions ||--o{ question_versions : versions
  questions ||--o{ question_media : attaches
  questions ||--o{ question_tags : tagged
  tags ||--o{ question_tags : labels

  exams ||--o{ exam_sections : organizes
  exams ||--o{ exam_blueprints : defines
  exams ||--o{ exam_assignments : assigns
  exam_assignments ||--o{ exam_links : issues
  users ||--o{ exam_links : receives

  exam_assignments ||--o{ attempts : spawns
  users ||--o{ attempts : takes
  attempts ||--o{ attempt_questions : freezes_order
  attempts ||--o{ responses : records
  responses ||--o{ response_grades : scored_by
  rubrics ||--o{ response_grades : guides
  attempts ||--o{ grading_assignments : queued_for

  attempts ||--o{ integrity_events : emits
  attempts ||--o| risk_scores : evaluated_to
  attempts ||--o| integrity_cases : escalated_to

  questions ||--o{ question_usage_history : tracks
  questions ||--o{ item_statistics : summarizes
  users ||--o{ student_skill_stats : aggregates

  users ||--o{ notifications : receives
  users ||--o{ audit_logs : performs
```

## 2. Table Catalog (30 Core Tables)

1. `users` — `id (uuid PK)`, `email`, `phone`, `full_name`, `password_hash (argon2id)`, `totp_secret_enc`, `mfa_enabled`, `locale ('fa'|'en')`, `status`, `created_at`.
2. `roles` — `id`, `code ('super_admin'|'admin'|'author'|'grader'|'proctor'|'student')`.
3. `user_roles` — `(user_id, role_id)` composite PK.
4. `classes` — `id`, `name`, `join_code (unique)`, `auto_approve`, `cefr_target`, `created_by`, `archived_at`.
5. `class_memberships` — `(class_id, user_id)` PK, `joined_at`, `status`.
6. `class_join_requests` — `id`, `class_id`, `user_id`, `status ('pending'|'approved'|'rejected')`, `reviewed_by`, `reviewed_at`.
7. `passages` — `id`, `type ('reading'|'listening')`, `title`, `content_html_sanitized`, `media_id`, `cefr_level`, `word_count`.
8. `tags` — `id`, `kind ('skill'|'sub_skill'|'topic'|'custom')`, `slug (unique)`, `label_en`, `label_fa`.
9. `questions` — `id`, `type_key`, `passage_id (nullable)`, `skill`, `sub_skill`, `cefr_level`, `difficulty_est (numeric)`, `status ('draft'|'approved'|'retired')`, `current_version_id`, `author_id`.
10. `question_versions` — `id`, `question_id`, `version_num`, `prompt_payload (jsonb)`, `answer_key (jsonb, ISOLATED)`, `explanation`, `scoring_mode ('auto'|'manual'|'hybrid')`, `max_score`, `created_at`.
11. `question_media` — `id`, `question_id`, `storage_key`, `mime_type`, `byte_size`, `sha256`, `max_plays`, `duration_sec`, `scan_status`.
12. `question_tags` — `(question_id, tag_id)` composite PK.
13. `exams` — `id`, `title`, `status`, `window_start`, `window_end`, `duration_sec`, `grace_sec`, `attempts_allowed`, `navigation_policy`, `results_policy`, `shuffle_config (jsonb)`, `repetition_policy (jsonb)`, `integrity_policy (jsonb)`, `variant_code ('A'|'B'|'C'|null)`.
14. `exam_sections` — `id`, `exam_id`, `position`, `title`, `time_limit_sec`, `instructions`.
15. `exam_blueprints` — `id`, `exam_id`, `section_id`, `rule_json (jsonb: skill, cefr, count, type)`.
16. `exam_assignments` — `id`, `exam_id`, `target_type ('class'|'user')`, `target_id`, `override_json (extra_time_sec, accommodations, max_attempts)`, `created_by`.
17. `exam_links` — `id`, `assignment_id`, `student_id`, `token_hash (bytea, SHA-256 unique)`, `pin_hash (argon2id)`, `device_hash`, `valid_from`, `valid_until`, `revoked_at`, `failed_attempts`, `locked_until`, `multi_device_alert_at`.
18. `attempts` — `id`, `assignment_id`, `exam_id`, `student_id`, `link_id`, `variant_seed (bigint)`, `status ('prepared'|'in_progress'|'submitted'|'graded'|'invalidated')`, `started_at`, `deadline_at`, `submitted_at`, `last_seq`, `bundle_sha256`, `client_clock_drift_ms`.
19. `attempt_questions` — `(attempt_id, position)` PK, `section_id`, `question_version_id`, `option_order (smallint[])`, `variant_params (jsonb)`.
20. `responses` (**PARTITIONED by month on `recorded_at`**) — `id`, `attempt_id`, `student_id`, `question_version_id`, `version_num`, `seq`, `idempotency_key`, `answer_payload (jsonb)`, `is_flagged`, `time_spent_ms`, `change_count`, `typing_stats (jsonb — NO keystrokes)`, `recorded_at`.
21. `rubrics` — `id`, `name`, `criteria (jsonb: label, max_points, descriptors[])`.
22. `response_grades` — `id`, `response_id`, `grader_id`, `score`, `rubric_scores (jsonb)`, `comment`, `is_double_mark`, `is_override`, `override_reason`, `graded_at`.
23. `grading_assignments` — `id`, `attempt_id`, `question_version_id`, `assigned_to`, `status`, `due_at`.
24. `integrity_events` (**PARTITIONED by month on `received_at`**) — `id (bigserial)`, `attempt_id`, `student_id`, `question_id (nullable)`, `event_type (smallint code)`, `rel_ms (int)`, `duration_ms (int)`, `meta (jsonb compact)`, `received_at`.
25. `risk_scores` — `attempt_id (PK)`, `total_score (numeric)`, `risk_level ('low'|'medium'|'high')`, `breakdown (jsonb: signal, raw_count, weighted_points, explanation)`, `similarity_flags (jsonb)`, `model_version`, `computed_at`.
26. `integrity_cases` — `id`, `attempt_id (unique)`, `status ('flagged'|'under_review'|'cleared'|'warning'|'invalidated'|'retake_allowed')`, `assigned_to`, `decision_reason`, `notes`, `decided_at`.
27. `question_usage_history` — `id`, `student_id`, `question_id`, `exam_id`, `attempt_id`, `seen_at`, `is_correct (smallint)`. Index on `(student_id, seen_at DESC)` and `(student_id, question_id)`.
28. `item_statistics` — `question_version_id (PK)`, `attempt_count`, `p_value (difficulty)`, `discrimination_index`, `avg_time_ms`, `distractor_dist (jsonb)`, `bad_item_flag`, `updated_at`.
29. `student_skill_stats` — `(student_id, skill, sub_skill, cefr_level)` PK, `answered`, `correct`, `avg_time_ms`, `mastery_score`, `updated_at`.
30. `ai_jobs` — `id`, `agent_key`, `prompt_template_version`, `input_hash (unique cache)`, `redacted_input`, `output_json`, `provider`, `token_cost_usd`, `status`, `reviewed_by`, `created_at`.
31. `audit_logs` (**Append-only, hash-chained**) — `seq (bigserial PK)`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `reason`, `prev_hash (bytea)`, `entry_hash (bytea)`, `created_at`.
32. `notifications` — `id`, `user_id`, `kind`, `payload (jsonb)`, `read_at`, `created_at`.
33. `settings` — `key (PK)`, `value_json`, `updated_by`, `updated_at`.

## 3. Partitioning, Indexing & Archiving Strategy

- `integrity_events` and `responses` use PostgreSQL **declarative range partitioning by month** (`YYYY_MM`), pre-created 2 months ahead by a scheduled worker job.
- Hot retention: 6 months on primary NVMe; cold partitions are detached, compressed via `pg_dump --format=custom`, encrypted with AES-256-GCM, and archived to MinIO cold bucket after 6 months (configurable for institutional compliance).
- Keyset pagination (`WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`) is mandatory for all admin lists; `OFFSET` pagination is prohibited.

## 4. Key-Free Student View & Row-Level Security (RLS)

```sql
-- Key-free projection: role_exam_api has SELECT only on this view, NEVER on question_versions
CREATE VIEW v_questions_student_safe AS
SELECT q.id AS question_id, q.type_key, q.passage_id, q.skill, q.cefr_level,
       qv.id AS version_id, qv.prompt_payload, qv.max_score, qv.scoring_mode
FROM questions q
JOIN question_versions qv ON qv.id = q.current_version_id
WHERE q.status = 'approved';

REVOKE ALL ON question_versions FROM role_exam_api;
GRANT SELECT ON v_questions_student_safe TO role_exam_api;

-- RLS isolation: even if application code drops a WHERE clause, a student cannot read another's rows
ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY attempts_student_isolation ON attempts
  FOR ALL TO role_exam_api
  USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

ALTER TABLE responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY responses_student_isolation ON responses
  FOR ALL TO role_exam_api
  USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
```

Transaction middleware under PgBouncer transaction mode **always** executes `SELECT set_config('app.current_user_id', $1, true)` inside the transaction (`is_local = true`) so tenant context never leaks across pooled connections.
