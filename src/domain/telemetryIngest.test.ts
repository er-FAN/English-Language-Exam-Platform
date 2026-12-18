import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTypingStats,
  evaluateTelemetryRisk,
  ingestTelemetryBatch,
  type TelemetryEvent,
} from './telemetryIngest';

test('computeTypingStats returns privacy-safe aggregate rates only', () => {
  const stats = computeTypingStats({
    charCount: 300,
    elapsedMs: 60_000,
    backspaceCount: 30,
    maxBurstChars: 14,
  });
  assert.equal(stats.wordsPerMinute, 60);
  assert.ok(stats.backspaceRatio > 0 && stats.backspaceRatio < 0.2);
  assert.equal(stats.burstCharsPerSec, 14);
});

test('ingestTelemetryBatch deduplicates idempotency keys and blocks forbidden raw keystroke fields', () => {
  const batch: TelemetryEvent[] = [
    { idempotencyKey: 'evt-1', attemptId: 'att-1', eventType: 'tab_switch', occurredAtClientMs: 100 },
    {
      idempotencyKey: 'evt-2',
      attemptId: 'att-1',
      eventType: 'typing_stats',
      occurredAtClientMs: 200,
      meta: { rawText: 'SECRET_KEYSTROKES' },
    },
    { idempotencyKey: 'evt-3', attemptId: 'att-1', eventType: 'paste_large', occurredAtClientMs: 300, meta: { charLen: 140 } },
  ];

  const first = ingestTelemetryBatch([], new Set(), batch);
  assert.equal(first.accepted, 2);
  assert.equal(first.rejected, 1);
  assert.equal(first.duplicates, 0);

  const replay = ingestTelemetryBatch(first.storedEvents, first.seenKeys, batch);
  assert.equal(replay.accepted, 0);
  assert.equal(replay.duplicates, 2);
  assert.equal(replay.rejected, 1);
});

test('evaluateTelemetryRisk reuses Phase 0 mobile dampening and never auto-fails', () => {
  const events: TelemetryEvent[] = [
    { idempotencyKey: 't1', attemptId: 'att-1', eventType: 'tab_switch', occurredAtClientMs: 1 },
    { idempotencyKey: 't2', attemptId: 'att-1', eventType: 'tab_switch', occurredAtClientMs: 2 },
    { idempotencyKey: 't3', attemptId: 'att-1', eventType: 'tab_switch', occurredAtClientMs: 3 },
    { idempotencyKey: 'f1', attemptId: 'att-1', eventType: 'fullscreen_exit', occurredAtClientMs: 4 },
    { idempotencyKey: 'f2', attemptId: 'att-1', eventType: 'fullscreen_exit', occurredAtClientMs: 5 },
  ];

  const desktop = evaluateTelemetryRisk(events, 'desktop');
  const mobile = evaluateTelemetryRisk(events, 'mobile');
  assert.equal(desktop.autoFailAllowed, false);
  assert.equal(mobile.autoFailAllowed, false);
  assert.ok(mobile.totalScore < desktop.totalScore);
  assert.equal(desktop.riskLevel, 'medium');
  assert.equal(mobile.riskLevel, 'low');
});
