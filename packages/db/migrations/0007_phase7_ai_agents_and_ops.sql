-- Phase 7: AI agent registry, versioned prompt templates, PII-redacted invocation logs
-- Reversible via 0007_down.sql

CREATE TABLE IF NOT EXISTS ai_agent_configs (
  agent_key text PRIMARY KEY CHECK (agent_key IN (
    'writing_scoring_suggestion',
    'question_draft_generator',
    'integrity_case_summary',
    'student_study_feedback'
  )),
  enabled boolean NOT NULL DEFAULT false,
  provider_adapter text NOT NULL DEFAULT 'local_self_hosted' CHECK (provider_adapter IN (
    'local_self_hosted',
    'gemini_server_proxy',
    'openai_compatible'
  )),
  daily_token_cap integer NOT NULL DEFAULT 200000 CHECK (daily_token_cap >= 0),
  monthly_usd_cap numeric(10, 4) NOT NULL DEFAULT 25.0000 CHECK (monthly_usd_cap >= 0),
  requires_human_confirmation boolean NOT NULL DEFAULT true,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_prompt_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text NOT NULL REFERENCES ai_agent_configs(agent_key) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version >= 1),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'retired')),
  system_prompt text NOT NULL,
  user_template text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agent_key, version)
);

CREATE TABLE IF NOT EXISTS ai_invocation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_key text NOT NULL REFERENCES ai_agent_configs(agent_key) ON DELETE RESTRICT,
  template_version integer NOT NULL,
  provider_adapter text NOT NULL,
  cache_key_sha256 text NOT NULL,
  cache_hit boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('succeeded', 'degraded', 'blocked_budget', 'blocked_disabled', 'failed')),
  redacted_input text NOT NULL,
  redacted_output text,
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  estimated_cost_usd numeric(10, 6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  latency_ms integer NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  human_confirmed boolean NOT NULL DEFAULT false,
  confirmed_by text,
  confirmed_at timestamptz,
  requested_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_invocation_logs_agent_created
  ON ai_invocation_logs (agent_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_invocation_logs_cache_key
  ON ai_invocation_logs (cache_key_sha256);

-- Strictly isolate AI tables away from the hot student exam delivery role.
-- If AI is disabled or down, student exam delivery continues completely unaffected.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_exam_api') THEN
    REVOKE ALL ON ai_agent_configs FROM role_exam_api;
    REVOKE ALL ON ai_prompt_templates FROM role_exam_api;
    REVOKE ALL ON ai_invocation_logs FROM role_exam_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'role_admin_api') THEN
    GRANT SELECT, INSERT, UPDATE ON ai_agent_configs TO role_admin_api;
    GRANT SELECT, INSERT, UPDATE ON ai_prompt_templates TO role_admin_api;
    GRANT SELECT, INSERT, UPDATE ON ai_invocation_logs TO role_admin_api;
  END IF;
END $$;

ALTER TABLE ai_agent_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_prompt_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_invocation_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY ai_configs_staff_only ON ai_agent_configs
  USING (current_setting('app.role', true) IN ('super_admin', 'academic_admin', 'grader', 'proctor'));
CREATE POLICY ai_templates_staff_only ON ai_prompt_templates
  USING (current_setting('app.role', true) IN ('super_admin', 'academic_admin', 'grader'));
CREATE POLICY ai_logs_staff_only ON ai_invocation_logs
  USING (current_setting('app.role', true) IN ('super_admin', 'academic_admin', 'grader', 'proctor'));
