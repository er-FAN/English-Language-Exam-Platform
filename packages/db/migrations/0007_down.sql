-- Phase 7 rollback: drop AI agent layer tables
DROP TABLE IF EXISTS ai_invocation_logs;
DROP TABLE IF EXISTS ai_prompt_templates;
DROP TABLE IF EXISTS ai_agent_configs;
