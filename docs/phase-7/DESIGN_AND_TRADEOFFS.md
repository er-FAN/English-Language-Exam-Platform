# Phase 7 — Design & Trade-Offs (AI Agent Layer & Operations)

## Swappable AI Adapter Pattern (§8.8)
- `AiProviderAdapter` decouples agent logic from any single vendor. Supports `local_self_hosted` (default offline/preview adapter requiring zero external keys), `gemini_server_proxy`, and `openai_compatible` backends.
- External API keys are never exposed in client UI; they belong strictly in server-side secrets/env on backend worker processes.

## Isolation & Graceful Degradation
- Database migration `0007_phase7_ai_agents_and_ops.sql` revokes all privileges on `ai_agent_configs`, `ai_prompt_templates`, and `ai_invocation_logs` from `role_exam_api`.
- If an AI provider fails or hits budget caps, `invokeAiAgent()` exhausts bounded retries and returns `status: 'degraded'` or `status: 'blocked_budget'` without interrupting student exam delivery or manual grading.

## Privacy & Human-in-the-Loop Governance
- `redactPii()` strips emails, phone/ID patterns, and Bearer tokens before passing text to adapters or persisting logs.
- Every generated rubric note, draft question, integrity summary, and study plan requires explicit human confirmation (`humanConfirmed`).

## Honesty Clause — Load Testing
- `/tests/load/exam-500-to-800.js` defines runnable k6 scenarios for start spike, 45s autosave steady state, and submit spike with hard thresholds (`p95 < 500 ms`, `errorRate < 0.1%`). Actual measured throughput/latency must be recorded after executing against a deployed staging VPS.
