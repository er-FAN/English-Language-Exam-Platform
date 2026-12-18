import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_QUESTIONS } from '../data/phase2Seed';
import {
  buildPreDownloadedBundle,
  canNavigateToQuestion,
  computeRemainingServerMs,
  createAutosaveDelta,
  formatCountdown,
  gradeSubmittedAttempt,
  ingestAutosaveBatch,
} from './examRunner';

test('buildPreDownloadedBundle strips all answer keys and produces deterministic SHA-256 digest', async () => {
  const subset = SEED_QUESTIONS.slice(0, 4);
  const b1 = await buildPreDownloadedBundle({
    attemptId: 'att-1',
    examId: 'exam-1',
    examTitle: 'Sample Exam',
    variantLabel: 'A',
    navigationPolicy: 'free',
    durationMinutes: 30,
    serverNowMs: 1_700_000_000_000,
    bankItems: subset,
    jitterSeed: 42,
  });
  const b2 = await buildPreDownloadedBundle({
    attemptId: 'att-1',
    examId: 'exam-1',
    examTitle: 'Sample Exam',
    variantLabel: 'A',
    navigationPolicy: 'free',
    durationMinutes: 30,
    serverNowMs: 1_700_000_000_000,
    bankItems: subset,
    jitterSeed: 42,
  });

  assert.equal(b1.bundleSha256.length, 64);
  assert.equal(b1.bundleSha256, b2.bundleSha256);
  const serialized = JSON.stringify(b1.questions);
  assert.equal(serialized.includes('answerKey'), false);
  assert.equal(serialized.includes('explanation'), false);
  assert.equal(computeRemainingServerMs(b1.expiresAtServerMs, b1.startedAtServerMs + 60_000, 0), 29 * 60_000);
  // Local clock rolled backward by 10m still cannot extend server-offset timer
  assert.equal(computeRemainingServerMs(b1.expiresAtServerMs, b1.startedAtServerMs - 600_000, 660_000), 29 * 60_000);
  assert.equal(formatCountdown(90_000), '01:30');
});

test('canNavigateToQuestion enforces forward_only policy', () => {
  assert.equal(canNavigateToQuestion('free', 2, 0, 5), true);
  assert.equal(canNavigateToQuestion('forward_only', 2, 1, 5), false);
  assert.equal(canNavigateToQuestion('forward_only', 2, 3, 5), true);
  assert.equal(canNavigateToQuestion('forward_only', 4, 5, 5), false);
});

test('ingestAutosaveBatch deduplicates idempotency keys and ignores stale revisions', () => {
  const d1 = createAutosaveDelta('att-1', 'Q-101', 1, { selectedIds: ['a'] }, 100);
  const d2 = createAutosaveDelta('att-1', 'Q-101', 2, { selectedIds: ['b'] }, 200);
  const d1OutOfOrder = createAutosaveDelta('att-1', 'Q-101', 1, { selectedIds: ['c'] }, 300);

  const first = ingestAutosaveBatch({}, new Set(), [d1, d2], 1000);
  assert.equal(first.accepted, 2);
  assert.equal(first.duplicates, 0);
  assert.deepEqual(first.nextServerAnswers['Q-101'].response, { selectedIds: ['b'] });

  // Replaying same batch yields duplicates only
  const replay = ingestAutosaveBatch(first.nextServerAnswers, first.nextSeenKeys, [d1, d2], 2000);
  assert.equal(replay.accepted, 0);
  assert.equal(replay.duplicates, 2);

  // New key with stale revision is ignored
  const stale = ingestAutosaveBatch(
    replay.nextServerAnswers,
    replay.nextSeenKeys,
    [{ ...d1OutOfOrder, idempotencyKey: 'auto:att-1:Q-101:late-old' }],
    3000,
  );
  assert.equal(stale.staleIgnored, 1);
  assert.deepEqual(stale.nextServerAnswers['Q-101'].response, { selectedIds: ['b'] });
});

test('gradeSubmittedAttempt scores objective items server-side and queues essay for manual review', () => {
  const items = [SEED_QUESTIONS[0], SEED_QUESTIONS[12]]; // Q-101 (mcq_single), Q-113 (writing_essay)
  const graded = gradeSubmittedAttempt(items, {
    'Q-101': { response: { selectedIds: ['b'] }, revision: 1, savedAtServerMs: 1000 },
    'Q-113': { response: { text: 'Continuous coursework encourages steady learning throughout the semester with constructive instructor feedback.' }, revision: 1, savedAtServerMs: 1000 },
  });
  assert.equal(graded.autoScore, 2);
  assert.equal(graded.maxScore, 12);
  assert.equal(graded.autoGradedCount, 1);
  assert.equal(graded.manualPendingCount, 1);
});
