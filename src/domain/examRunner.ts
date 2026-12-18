/**
 * Pure Exam Runner domain logic: key-free bundle pre-download with SHA-256 digest,
 * server-authoritative clock-offset timer, navigation policy guard,
 * offline-tolerant idempotent autosave queue, and server-side grading summary.
 */

import { sha256Hex } from './personalLinks';
import {
  DEFAULT_QUESTION_TYPE_REGISTRY,
  toStudentSafeQuestion,
  type QuestionBankItem,
  type StudentResponseValue,
  type StudentSafeQuestion,
} from './questionTypes';
import type { NavigationPolicy } from './examBuilder';

export interface PreDownloadedExamBundle {
  readonly attemptId: string;
  readonly examId: string;
  readonly examTitle: string;
  readonly variantLabel: 'A' | 'B' | 'C';
  readonly navigationPolicy: NavigationPolicy;
  readonly startedAtServerMs: number;
  readonly expiresAtServerMs: number;
  readonly serverNowAtIssueMs: number;
  readonly questions: readonly StudentSafeQuestion[];
  readonly bundleSha256: string;
  readonly jitterSyncDelayMs: number;
}

export interface AutosaveDelta {
  readonly idempotencyKey: string;
  readonly attemptId: string;
  readonly questionId: string;
  readonly revision: number;
  readonly response: StudentResponseValue;
  readonly queuedAtClientMs: number;
}

export interface ServerAnswerState {
  readonly response: StudentResponseValue;
  readonly revision: number;
  readonly savedAtServerMs: number;
}

export interface IngestAnswersResult {
  readonly accepted: number;
  readonly duplicates: number;
  readonly staleIgnored: number;
  readonly nextServerAnswers: Record<string, ServerAnswerState>;
  readonly nextSeenKeys: Set<string>;
}

export interface AttemptGradingSummary {
  readonly autoScore: number;
  readonly maxScore: number;
  readonly autoGradedCount: number;
  readonly manualPendingCount: number;
  readonly perQuestion: readonly {
    readonly questionId: string;
    readonly scoringMode: string;
    readonly score: number;
    readonly maxScore: number;
    readonly needsManualReview: boolean;
    readonly feedback: string;
  }[];
}

/** Build a key-free pre-downloadable exam bundle with deterministic SHA-256 integrity hash. */
export async function buildPreDownloadedBundle(input: {
  readonly attemptId: string;
  readonly examId: string;
  readonly examTitle: string;
  readonly variantLabel: 'A' | 'B' | 'C';
  readonly navigationPolicy: NavigationPolicy;
  readonly durationMinutes: number;
  readonly serverNowMs: number;
  readonly bankItems: readonly QuestionBankItem[];
  readonly jitterSeed?: number;
}): Promise<PreDownloadedExamBundle> {
  const questions = input.bankItems.map((q) => toStudentSafeQuestion(q));
  const payloadStr = JSON.stringify({
    attemptId: input.attemptId,
    examId: input.examId,
    variantLabel: input.variantLabel,
    questions,
  });
  const bundleSha256 = await sha256Hex(payloadStr);
  const jitterBase = Math.abs(input.jitterSeed ?? input.serverNowMs % 15000);
  return {
    attemptId: input.attemptId,
    examId: input.examId,
    examTitle: input.examTitle,
    variantLabel: input.variantLabel,
    navigationPolicy: input.navigationPolicy,
    startedAtServerMs: input.serverNowMs,
    expiresAtServerMs: input.serverNowMs + input.durationMinutes * 60_000,
    serverNowAtIssueMs: input.serverNowMs,
    questions,
    bundleSha256,
    jitterSyncDelayMs: 1000 + (jitterBase % 14000),
  };
}

/** Compute remaining exam milliseconds using server-client clock offset (immune to local clock tampering). */
export function computeRemainingServerMs(
  expiresAtServerMs: number,
  clientNowMs: number,
  clockOffsetMs: number,
): number {
  const estimatedServerNowMs = clientNowMs + clockOffsetMs;
  return Math.max(0, expiresAtServerMs - estimatedServerNowMs);
}

/** Format milliseconds as HH:MM:SS or MM:SS for tabular timer display. */
export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.ceil(Math.max(0, remainingMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Enforce navigation policy (`free` allows jumping anywhere; `forward_only` blocks going backward). */
export function canNavigateToQuestion(
  policy: NavigationPolicy,
  currentIndex: number,
  targetIndex: number,
  totalQuestions: number,
): boolean {
  if (targetIndex < 0 || targetIndex >= totalQuestions) return false;
  if (policy === 'forward_only' && targetIndex < currentIndex) return false;
  return true;
}

/** Create a deterministic idempotent autosave delta. */
export function createAutosaveDelta(
  attemptId: string,
  questionId: string,
  revision: number,
  response: StudentResponseValue,
  nowMs: number,
): AutosaveDelta {
  return {
    idempotencyKey: `auto:${attemptId}:${questionId}:r${revision}`,
    attemptId,
    questionId,
    revision,
    response,
    queuedAtClientMs: nowMs,
  };
}

/**
 * Server-side idempotent autosave ingest.
 * Deduplicates by idempotencyKey and ignores older client revisions so out-of-order offline flushes never overwrite newer answers.
 */
export function ingestAutosaveBatch(
  currentServerAnswers: Readonly<Record<string, ServerAnswerState>>,
  seenKeys: ReadonlySet<string>,
  deltas: readonly AutosaveDelta[],
  serverNowMs: number,
): IngestAnswersResult {
  const nextServerAnswers: Record<string, ServerAnswerState> = { ...currentServerAnswers };
  const nextSeenKeys = new Set(seenKeys);
  let accepted = 0;
  let duplicates = 0;
  let staleIgnored = 0;

  for (const delta of deltas) {
    if (nextSeenKeys.has(delta.idempotencyKey)) {
      duplicates += 1;
      continue;
    }
    nextSeenKeys.add(delta.idempotencyKey);
    const existing = nextServerAnswers[delta.questionId];
    if (existing && delta.revision <= existing.revision) {
      staleIgnored += 1;
      continue;
    }
    nextServerAnswers[delta.questionId] = {
      response: delta.response,
      revision: delta.revision,
      savedAtServerMs: serverNowMs,
    };
    accepted += 1;
  }

  return {
    accepted,
    duplicates,
    staleIgnored,
    nextServerAnswers,
    nextSeenKeys,
  };
}

/** Server-side grading at submit time using the real bank (never executed in the student bundle). */
export function gradeSubmittedAttempt(
  bankItems: readonly QuestionBankItem[],
  serverAnswers: Readonly<Record<string, ServerAnswerState>>,
): AttemptGradingSummary {
  let autoScore = 0;
  let maxScore = 0;
  let autoGradedCount = 0;
  let manualPendingCount = 0;
  const perQuestion: AttemptGradingSummary['perQuestion'][number][] = [];

  for (const item of bankItems) {
    const plugin = DEFAULT_QUESTION_TYPE_REGISTRY.get(item.typeKey);
    const response = serverAnswers[item.id]?.response ?? {};
    maxScore += item.maxScore;
    if (!plugin) {
      manualPendingCount += 1;
      perQuestion.push({
        questionId: item.id,
        scoringMode: 'manual',
        score: 0,
        maxScore: item.maxScore,
        needsManualReview: true,
        feedback: 'Queued for manual review.',
      });
      continue;
    }
    const graded = plugin.grade(item.prompt, item.answerKey, response, item.maxScore);
    const needsManualReview = graded.status === 'pending_manual';
    autoScore += graded.score;
    if (needsManualReview) {
      manualPendingCount += 1;
    } else {
      autoGradedCount += 1;
    }
    perQuestion.push({
      questionId: item.id,
      scoringMode: plugin.scoringMode,
      score: graded.score,
      maxScore: graded.maxScore,
      needsManualReview,
      feedback: graded.feedback,
    });
  }

  return {
    autoScore: Number(autoScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    autoGradedCount,
    manualPendingCount,
    perQuestion,
  };
}
