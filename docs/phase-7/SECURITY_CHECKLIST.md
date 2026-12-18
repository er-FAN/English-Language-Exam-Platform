# Phase 7 — Security Checklist

- [x] **No client-side API keys**: Zero API key input fields or hardcoded credentials in the frontend bundle; external keys belong strictly in backend secrets/env.
- [x] **PII minimization before logging/dispatch**: `redactPii()` strips emails, phone/ID numbers, and Bearer tokens prior to adapter invocation and invocation log storage.
- [x] **Least-privilege DB isolation**: `role_exam_api` has zero access to `ai_agent_configs`, `ai_prompt_templates`, and `ai_invocation_logs` via explicit `REVOKE ALL` and RLS policies.
- [x] **Human final authority**: Every AI output enters unconfirmed advisory/draft status requiring explicit human confirmation (`humanConfirmed`).
- [x] **Cost/abuse protection**: Feature toggles plus daily token and monthly USD caps block runaway usage (`blocked_disabled`, `blocked_budget`).
- [x] **Honest performance disclosure**: k6 load script is clearly marked as pending real VPS execution with zero fabricated benchmark numbers.
