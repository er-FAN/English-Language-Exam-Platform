import assert from 'node:assert/strict';
import test from 'node:test';
import {
  confirmAiLogEntry,
  evaluateLoadTestThresholds,
  invokeAiAgent,
  LOCAL_SELF_HOSTED_ADAPTER,
  redactPii,
  SIMULATED_OUTAGE_ADAPTER,
  type AiAgentConfig,
  type PromptTemplateRecord,
} from './aiAgentLayer';

const baseConfig: AiAgentConfig = {
  agentKey: 'writing_scoring_suggestion',
  label: 'Writing Rubric Suggestions',
  description: 'Draft rubric feedback',
  enabled: true,
  providerAdapter: 'local_self_hosted',
  dailyTokenCap: 5000,
  monthlyUsdCap: 10,
  requiresHumanConfirmation: true,
};

const baseTemplate: PromptTemplateRecord = {
  id: 'tpl-w-2',
  agentKey: 'writing_scoring_suggestion',
  version: 2,
  status: 'active',
  systemPrompt: 'Advisory rubric feedback only.',
  userTemplate: '{{redacted_text}}',
};

test('redactPii masks emails, phone/ID numbers, and bearer tokens', () => {
  const input = 'Contact sara.ahmadi@example.edu or +98 912 345 6789 with Bearer eyJhbGciOiJIUzI1NiJ9';
  const output = redactPii(input);
  assert.ok(!output.includes('sara.ahmadi@example.edu'));
  assert.ok(!output.includes('912 345 6789'));
  assert.ok(!output.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(output.includes('[REDACTED_EMAIL]'));
  assert.ok(output.includes('[REDACTED_PHONE_OR_ID]'));
  assert.ok(output.includes('[REDACTED_TOKEN]'));
});

test('invokeAiAgent enforces feature toggle, deterministic cache hits, and human confirmation', async () => {
  const disabledLog = await invokeAiAgent({
    config: { ...baseConfig, enabled: false },
    template: baseTemplate,
    rawInput: 'Essay text.',
    requestedBy: 'admin@lexicon.edu',
    adapter: LOCAL_SELF_HOSTED_ADAPTER,
    existingLogs: [],
  });
  assert.equal(disabledLog.status, 'blocked_disabled');

  const first = await invokeAiAgent({
    config: baseConfig,
    template: baseTemplate,
    rawInput: 'Email me at student@test.edu. Urban transport reduces emissions.',
    requestedBy: 'grader@lexicon.edu',
    adapter: LOCAL_SELF_HOSTED_ADAPTER,
    existingLogs: [],
  });
  assert.equal(first.status, 'succeeded');
  assert.equal(first.cacheHit, false);
  assert.equal(first.humanConfirmed, false);
  assert.ok(!first.redactedInput.includes('student@test.edu'));

  const second = await invokeAiAgent({
    config: baseConfig,
    template: baseTemplate,
    rawInput: 'Email me at student@test.edu. Urban transport reduces emissions.',
    requestedBy: 'grader@lexicon.edu',
    adapter: LOCAL_SELF_HOSTED_ADAPTER,
    existingLogs: [first],
  });
  assert.equal(second.status, 'succeeded');
  assert.equal(second.cacheHit, true);

  const confirmed = confirmAiLogEntry(first, 'grader@lexicon.edu');
  assert.equal(confirmed.humanConfirmed, true);
  assert.equal(confirmed.confirmedBy, 'grader@lexicon.edu');
});

test('invokeAiAgent blocks over budget and degrades gracefully after retries', async () => {
  const overCapLog = await invokeAiAgent({
    config: { ...baseConfig, dailyTokenCap: 10 },
    template: baseTemplate,
    rawInput: 'Short essay.',
    requestedBy: 'admin@lexicon.edu',
    adapter: LOCAL_SELF_HOSTED_ADAPTER,
    existingLogs: [
      {
        id: 'prior',
        agentKey: baseConfig.agentKey,
        templateVersion: 2,
        providerAdapter: 'local_self_hosted',
        cacheKey: 'different',
        cacheHit: false,
        status: 'succeeded',
        redactedInput: 'x',
        redactedOutput: 'y',
        inputTokens: 12,
        outputTokens: 12,
        estimatedCostUsd: 0,
        attemptsUsed: 1,
        humanConfirmed: false,
        requestedBy: 'admin@lexicon.edu',
        createdAtIso: '2026-12-18T00:00:00.000Z',
      },
    ],
  });
  assert.equal(overCapLog.status, 'blocked_budget');

  const degraded = await invokeAiAgent({
    config: baseConfig,
    template: baseTemplate,
    rawInput: 'Retry test essay.',
    requestedBy: 'admin@lexicon.edu',
    adapter: SIMULATED_OUTAGE_ADAPTER,
    existingLogs: [],
    maxRetries: 2,
  });
  assert.equal(degraded.status, 'degraded');
  assert.equal(degraded.attemptsUsed, 3);
  assert.ok(degraded.redactedOutput.includes('unaffected'));
});

test('evaluateLoadTestThresholds enforces p95 < 500ms, p99 < 1200ms, error < 0.1%', () => {
  const ok = evaluateLoadTestThresholds({ vus: 800, p95Ms: 310, p99Ms: 780, errorRatePct: 0.04 });
  assert.equal(ok.pass, true);
  assert.ok(ok.summary.startsWith('PASS'));

  const fail = evaluateLoadTestThresholds({ vus: 800, p95Ms: 620, p99Ms: 900, errorRatePct: 0.02 });
  assert.equal(fail.pass, false);
  assert.equal(fail.p95Pass, false);
});
