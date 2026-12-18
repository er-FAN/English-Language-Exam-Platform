/**
 * Privacy-respecting telemetry collector & idempotent ingest pipeline.
 *
 * Honesty & privacy invariants:
 * - Zero camera, microphone, or screen-recording permissions.
 * - Zero raw keystroke capture or pasted text storage (summary counts & typing stats only).
 * - Deduplicates batches strictly by event idempotencyKey.
 * - Pipes accepted counts directly into Phase 0's explainable `evaluateRiskScore()` (no auto-fail).
 */

import {
  DEFAULT_RISK_POLICY,
  evaluateRiskScore,
  type RiskEvaluationResult,
} from './riskScoring';

export type TelemetryEventType =
  | 'tab_switch'
  | 'copy_cut_attempt'
  | 'paste_large'
  | 'fullscreen_exit'
  | 'devtools_heuristic'
  | 'audio_play'
  | 'typing_stats'
  | 'offline_gap';

export interface TelemetryEvent {
  readonly idempotencyKey: string;
  readonly attemptId: string;
  readonly eventType: TelemetryEventType;
  readonly occurredAtClientMs: number;
  readonly meta?: Readonly<Record<string, number | boolean | string>>;
}

export interface IngestTelemetryResult {
  readonly accepted: number;
  readonly duplicates: number;
  readonly rejected: number;
  readonly storedEvents: readonly TelemetryEvent[];
  readonly seenKeys: ReadonlySet<string>;
}

export interface TypingStatsSnapshot {
  readonly wordsPerMinute: number;
  readonly backspaceRatio: number;
  readonly burstCharsPerSec: number;
}

const MAX_BATCH_SIZE = 100;
const FORBIDDEN_META_KEYS = new Set([
  'rawtext',
  'keystrokes',
  'pastedtext',
  'clipboard',
  'audioblob',
  'videoblob',
]);

const ALLOWED_TYPES: ReadonlySet<TelemetryEventType> = new Set([
  'tab_switch',
  'copy_cut_attempt',
  'paste_large',
  'fullscreen_exit',
  'devtools_heuristic',
  'audio_play',
  'typing_stats',
  'offline_gap',
]);

/** Compute privacy-safe aggregate typing statistics (never stores raw characters). */
export function computeTypingStats(input: {
  readonly charCount: number;
  readonly elapsedMs: number;
  readonly backspaceCount: number;
  readonly maxBurstChars: number;
}): TypingStatsSnapshot {
  const minutes = Math.max(input.elapsedMs / 60_000, 0.05);
  const words = Math.max(0, input.charCount) / 5;
  const wordsPerMinute = Number(Math.min(250, words / minutes).toFixed(1));
  const totalKeys = Math.max(1, input.charCount + input.backspaceCount);
  const backspaceRatio = Number((Math.max(0, input.backspaceCount) / totalKeys).toFixed(2));
  const burstCharsPerSec = Number(Math.min(200, Math.max(0, input.maxBurstChars)).toFixed(1));
  return { wordsPerMinute, backspaceRatio, burstCharsPerSec };
}

/** Reject any telemetry event carrying forbidden raw content keys (defense in depth). */
function hasForbiddenRawData(meta?: Readonly<Record<string, number | boolean | string>>): boolean {
  if (!meta) return false;
  for (const key of Object.keys(meta)) {
    if (FORBIDDEN_META_KEYS.has(key.toLowerCase())) return true;
  }
  return false;
}

/**
 * Idempotent telemetry ingest pipeline.
 * Validates schema allowlist, rejects raw keystroke/clipboard fields, enforces batch cap,
 * and deduplicates strictly by idempotencyKey.
 */
export function ingestTelemetryBatch(
  existingEvents: readonly TelemetryEvent[],
  seenKeys: ReadonlySet<string>,
  batch: readonly TelemetryEvent[],
): IngestTelemetryResult {
  const nextSeen = new Set(seenKeys);
  const nextEvents = [...existingEvents];
  let accepted = 0;
  let duplicates = 0;
  let rejected = 0;

  const capped = batch.slice(0, MAX_BATCH_SIZE);
  rejected += Math.max(0, batch.length - MAX_BATCH_SIZE);

  for (const evt of capped) {
    if (!ALLOWED_TYPES.has(evt.eventType) || !evt.idempotencyKey || hasForbiddenRawData(evt.meta)) {
      rejected += 1;
      continue;
    }
    if (nextSeen.has(evt.idempotencyKey)) {
      duplicates += 1;
      continue;
    }
    nextSeen.add(evt.idempotencyKey);
    nextEvents.push(evt);
    accepted += 1;
  }

  return {
    accepted,
    duplicates,
    rejected,
    storedEvents: nextEvents,
    seenKeys: nextSeen,
  };
}

/** Aggregate stored telemetry events into Phase 0's explainable risk-scoring engine. */
export function evaluateTelemetryRisk(
  events: readonly TelemetryEvent[],
  deviceClass: 'desktop' | 'mobile',
): RiskEvaluationResult {
  const counts: Record<string, number> = {};
  for (const evt of events) {
    if (
      evt.eventType === 'tab_switch' ||
      evt.eventType === 'copy_cut_attempt' ||
      evt.eventType === 'paste_large' ||
      evt.eventType === 'fullscreen_exit' ||
      evt.eventType === 'devtools_heuristic' ||
      evt.eventType === 'offline_gap'
    ) {
      counts[evt.eventType] = (counts[evt.eventType] ?? 0) + 1;
    }
  }
  return evaluateRiskScore(counts, {
    ...DEFAULT_RISK_POLICY,
    mobileMode: deviceClass === 'mobile',
  });
}
