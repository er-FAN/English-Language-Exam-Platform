-- Phase 7 deterministic seed: AI agent registry & versioned prompt templates

INSERT INTO ai_agent_configs (agent_key, enabled, provider_adapter, daily_token_cap, monthly_usd_cap, requires_human_confirmation, updated_by)
VALUES
  ('writing_scoring_suggestion', true, 'local_self_hosted', 250000, 15.0000, true, 'system-seed'),
  ('question_draft_generator', true, 'local_self_hosted', 150000, 12.0000, true, 'system-seed'),
  ('integrity_case_summary', true, 'local_self_hosted', 100000, 8.0000, true, 'system-seed'),
  ('student_study_feedback', false, 'local_self_hosted', 120000, 10.0000, true, 'system-seed')
ON CONFLICT (agent_key) DO NOTHING;

INSERT INTO ai_prompt_templates (agent_key, version, status, system_prompt, user_template, created_by)
VALUES
  ('writing_scoring_suggestion', 1, 'retired',
   'Suggest IELTS writing scores strictly using the 4 criteria (0-2.5 each). Human grader confirms final mark.',
   'Essay: {{redacted_text}}', 'system-seed'),
  ('writing_scoring_suggestion', 2, 'active',
   'Provide advisory IELTS rubric bands (Task, Coherence, Lexical, Grammar, 0-2.5 ea) and 2 concise coaching notes. Never assign a final grade.',
   'CEFR: {{cefr}} | WordCount: {{words}} | Essay: {{redacted_text}}', 'system-seed'),
  ('question_draft_generator', 1, 'active',
   'Generate draft English assessment items with 1 key and 3 plausible distractors. Output always enters draft status for human approval.',
   'Skill: {{skill}} | CEFR: {{cefr}} | Topic: {{redacted_text}}', 'system-seed'),
  ('integrity_case_summary', 1, 'active',
   'Summarize exam integrity telemetry neutrally. Never accuse or recommend auto-fail; human reviewer decides.',
   'Signals: {{redacted_text}}', 'system-seed'),
  ('student_study_feedback', 1, 'active',
   'Produce encouraging, concrete English study tips based on skill percentages without revealing withheld grades.',
   'Skills: {{redacted_text}}', 'system-seed')
ON CONFLICT (agent_key, version) DO NOTHING;
