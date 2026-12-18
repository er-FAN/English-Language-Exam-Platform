/**
 * Phase 7 — Provider-agnostic AI Agent Layer (§8.8), PII redaction,
 * budget/toggle guards, caching, retry + graceful degradation, and k6 SLO checker.
 */

export type AiAgentKey =
  | 'writing_scoring_suggestion'
  | 'question_draft_generator'
  | 'integrity_case_summary'
  | 'student_study_feedback';

export type AiProviderKind = 'local_self_hosted' | 'gemini_server_proxy' | 'openai_compatible';

export type AiInvocationStatus =
  | 'succeeded'
  | 'degraded'
  | 'blocked_budget'
  | 'blocked_disabled'
  | 'failed';

export interface AiAgentConfig {
  readonly agentKey: AiAgentKey;
  readonly label: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly providerAdapter: AiProviderKind;
  readonly dailyTokenCap: number;
  readonly monthlyUsdCap: number;
  readonly requiresHumanConfirmation: boolean;
}

export interface PromptTemplateRecord {
  readonly id: string;
  readonly agentKey: AiAgentKey;
  readonly version: number;
  readonly status: 'draft' | 'active' | 'retired';
  readonly systemPrompt: string;
  readonly userTemplate: string;
}

export interface AiInvocationLog {
  readonly id: string;
  readonly agentKey: AiAgentKey;
  readonly templateVersion: number;
  readonly providerAdapter: AiProviderKind;
  readonly cacheKey: string;
  readonly cacheHit: boolean;
  readonly status: AiInvocationStatus;
  readonly redactedInput: string;
  readonly redactedOutput: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly estimatedCostUsd: number;
  readonly attemptsUsed: number;
  readonly humanConfirmed: boolean;
  readonly confirmedBy?: string;
  readonly requestedBy: string;
  readonly createdAtIso: string;
}

export interface AiProviderResponse {
  readonly text: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
}

export interface AiProviderAdapter {
  readonly kind: AiProviderKind;
  readonly label: string;
  invoke(request: {
    readonly agentKey: AiAgentKey;
    readonly systemPrompt: string;
    readonly redactedInput: string;
  }): Promise<AiProviderResponse>;
}

/** Redact obvious PII and credentials before sending to providers or writing logs. */
export function redactPii(raw: string): string {
  return raw
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(?:\+?\d[\d\s-]{8,14}\d)/g, '[REDACTED_PHONE_OR_ID]');
}

/** Deterministic FNV-1a hex digest suitable for browser and Node cache keys. */
export function buildCacheKey(agentKey: AiAgentKey, templateVersion: number, redactedInput: string): string {
  const material = `${agentKey}:v${templateVersion}:${redactedInput.trim().toLowerCase()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < material.length; i++) {
    hash ^= material.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `ai-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function estimateTokens(text: string): number {
  return Math.max(8, Math.ceil(text.trim().length / 4));
}

/** Deterministic offline/self-hosted adapter (no external API keys or outbound network). */
export const LOCAL_SELF_HOSTED_ADAPTER: AiProviderAdapter = {
  kind: 'local_self_hosted',
  label: 'Local Self-Hosted (Offline)',
  async invoke({ agentKey, redactedInput }) {
    const inputTokens = estimateTokens(redactedInput);
    let text = '';
    switch (agentKey) {
      case 'writing_scoring_suggestion': {
        const words = redactedInput.trim().split(/\s+/).filter(Boolean).length;
        const task = words >= 120 ? 2.0 : words >= 60 ? 1.5 : 1.0;
        const coherence = redactedInput.includes('.') ? 2.0 : 1.5;
        const lexical = words >= 90 ? 1.5 : 1.0;
        const grammar = 2.0;
        const total = (task + coherence + lexical + grammar).toFixed(1);
        text = `[Advisory Draft — Human confirmation required] Suggested IELTS breakdown (${words} words): Task ${task}, Coherence ${coherence}, Lexical ${lexical}, Grammar ${grammar} (Total ${total}/10). Coaching note: strengthen topic transitions and verify tense consistency.`;
        break;
      }
      case 'question_draft_generator':
        text = `[Draft Status — Needs Academic Approval] Stem: Based on "${redactedInput.slice(0, 60)}", choose the best B2 completion. Key: (B) sustainable policy. Distractors: (A) temporary rumor, (C) rigid habit, (D) passive delay.`;
        break;
      case 'integrity_case_summary':
        text = `[Neutral Summary — Human decides, never auto-fail] Observed telemetry summary: ${redactedInput.slice(0, 140)}. Context check recommended before closing; single signals do not establish misconduct.`;
        break;
      case 'student_study_feedback':
        text = `[Personalized Study Note] Based on released skill indicators (${redactedInput.slice(0, 100)}), focus next week on timed reading inference drills and structured paragraph planning.`;
        break;
    }
    const outputTokens = estimateTokens(text);
    return { text, inputTokens, outputTokens, costUsd: 0 };
  },
};

/** Simulated external outage adapter to test retry + graceful degradation. */
export const SIMULATED_OUTAGE_ADAPTER: AiProviderAdapter = {
  kind: 'gemini_server_proxy',
  label: 'External Proxy (Simulated Outage)',
  async invoke() {
    throw new Error('Upstream provider timeout (503)');
  },
};

export interface InvokeAgentParams {
  readonly config: AiAgentConfig;
  readonly template: PromptTemplateRecord;
  readonly rawInput: string;
  readonly requestedBy: string;
  readonly adapter: AiProviderAdapter;
  readonly existingLogs: readonly AiInvocationLog[];
  readonly maxRetries?: number;
  readonly nowIso?: string;
}

/**
 * Invoke an AI agent with strict toggle check, cost/token budget guard,
 * PII redaction, deterministic caching, retry loop, and graceful degradation.
 */
export async function invokeAiAgent(params: InvokeAgentParams): Promise<AiInvocationLog> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const maxRetries = Math.max(0, Math.min(3, params.maxRetries ?? 2));
  const redactedInput = redactPii(params.rawInput);
  const cacheKey = buildCacheKey(params.config.agentKey, params.template.version, redactedInput);
  const logId = `ailog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  if (!params.config.enabled) {
    return {
      id: logId,
      agentKey: params.config.agentKey,
      templateVersion: params.template.version,
      providerAdapter: params.adapter.kind,
      cacheKey,
      cacheHit: false,
      status: 'blocked_disabled',
      redactedInput,
      redactedOutput: 'Agent is disabled by feature toggle. Core exam delivery is unaffected.',
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      attemptsUsed: 0,
      humanConfirmed: false,
      requestedBy: params.requestedBy,
      createdAtIso: nowIso,
    };
  }

  const usedTokens = params.existingLogs
    .filter((l) => l.agentKey === params.config.agentKey && l.status === 'succeeded' && !l.cacheHit)
    .reduce((acc, l) => acc + l.inputTokens + l.outputTokens, 0);
  const usedUsd = params.existingLogs
    .filter((l) => l.agentKey === params.config.agentKey && l.status === 'succeeded' && !l.cacheHit)
    .reduce((acc, l) => acc + l.estimatedCostUsd, 0);

  if (usedTokens >= params.config.dailyTokenCap || usedUsd >= params.config.monthlyUsdCap) {
    return {
      id: logId,
      agentKey: params.config.agentKey,
      templateVersion: params.template.version,
      providerAdapter: params.adapter.kind,
      cacheKey,
      cacheHit: false,
      status: 'blocked_budget',
      redactedInput,
      redactedOutput: 'Daily token or monthly USD cap reached. Requests paused until reset.',
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      attemptsUsed: 0,
      humanConfirmed: false,
      requestedBy: params.requestedBy,
      createdAtIso: nowIso,
    };
  }

  const cached = params.existingLogs.find(
    (l) => l.cacheKey === cacheKey && l.status === 'succeeded',
  );
  if (cached) {
    return {
      id: logId,
      agentKey: params.config.agentKey,
      templateVersion: params.template.version,
      providerAdapter: cached.providerAdapter,
      cacheKey,
      cacheHit: true,
      status: 'succeeded',
      redactedInput,
      redactedOutput: cached.redactedOutput,
      inputTokens: cached.inputTokens,
      outputTokens: cached.outputTokens,
      estimatedCostUsd: 0,
      attemptsUsed: 0,
      humanConfirmed: false,
      requestedBy: params.requestedBy,
      createdAtIso: nowIso,
    };
  }

  let attemptsUsed = 0;
  let lastError = 'Unknown provider error';
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    attemptsUsed += 1;
    try {
      const response = await params.adapter.invoke({
        agentKey: params.config.agentKey,
        systemPrompt: params.template.systemPrompt,
        redactedInput,
      });
      return {
        id: logId,
        agentKey: params.config.agentKey,
        templateVersion: params.template.version,
        providerAdapter: params.adapter.kind,
        cacheKey,
        cacheHit: false,
        status: 'succeeded',
        redactedInput,
        redactedOutput: redactPii(response.text),
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,
        estimatedCostUsd: Number(response.costUsd.toFixed(6)),
        attemptsUsed,
        humanConfirmed: false,
        requestedBy: params.requestedBy,
        createdAtIso: nowIso,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    id: logId,
    agentKey: params.config.agentKey,
    templateVersion: params.template.version,
    providerAdapter: params.adapter.kind,
    cacheKey,
    cacheHit: false,
    status: 'degraded',
    redactedInput,
    redactedOutput: `AI unavailable after ${attemptsUsed} attempts (${lastError}). Core exam delivery and manual grading remain unaffected.`,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    attemptsUsed,
    humanConfirmed: false,
    requestedBy: params.requestedBy,
    createdAtIso: nowIso,
  };
}

/** Record explicit human confirmation on an AI suggestion or draft. */
export function confirmAiLogEntry(
  log: AiInvocationLog,
  reviewerEmail: string,
): AiInvocationLog {
  if (log.status !== 'succeeded') return log;
  return {
    ...log,
    humanConfirmed: true,
    confirmedBy: reviewerEmail,
  };
}

export interface LoadTestMetricsInput {
  readonly vus: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly errorRatePct: number;
}

export interface LoadTestEvaluation {
  readonly pass: boolean;
  readonly p95Pass: boolean;
  readonly p99Pass: boolean;
  readonly errorRatePass: boolean;
  readonly summary: string;
}

/** Evaluate k6 load test metrics against Phase 0/7 hard SLO thresholds. */
export function evaluateLoadTestThresholds(input: LoadTestMetricsInput): LoadTestEvaluation {
  const p95Pass = input.p95Ms < 500;
  const p99Pass = input.p99Ms < 1200;
  const errorRatePass = input.errorRatePct < 0.1;
  const pass = p95Pass && p99Pass && errorRatePass;
  return {
    pass,
    p95Pass,
    p99Pass,
    errorRatePass,
    summary: pass
      ? `PASS at ${input.vus} VUs (p95 ${input.p95Ms}ms < 500ms, err ${input.errorRatePct}% < 0.1%)`
      : `FAIL at ${input.vus} VUs — review violated threshold(s)`,
  };
}
