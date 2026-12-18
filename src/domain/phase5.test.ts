import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWordShingles,
  computeTextSimilarity,
  computeWrongAnswerCorrelation,
  runSimilarityJob,
} from './similarity';
import { resolveIntegrityCase, type IntegrityCaseRecord } from './integrityCases';
import {
  checkInterRaterAgreement,
  computeRubricTotal,
  getVisibleCandidateName,
  type GradingQueueItem,
} from './manualGrading';

test('similarity detects overlapping 3-gram essays and ignores short boilerplate', () => {
  const shingles = buildWordShingles('one two three four', 3);
  assert.equal(shingles.size, 2);

  const high = computeTextSimilarity(
    'Universities should prioritize continuous coursework over timed final exams because regular assignments build steady habits.',
    'Universities should prioritize continuous coursework over timed final exams because regular assignments build strong habits.',
  );
  assert.ok(high.score > 0.65);

  const matches = runSimilarityJob(
    [
      {
        attemptId: 'a1',
        studentLabel: 'S1',
        questionId: 'Q-1',
        text: 'short text only',
        wrongOptionPairs: { 'Q-10': 'a', 'Q-11': 'b' },
      },
      {
        attemptId: 'a2',
        studentLabel: 'S2',
        questionId: 'Q-1',
        text: 'short text only',
        wrongOptionPairs: { 'Q-10': 'a', 'Q-11': 'b' },
      },
    ],
    { minJaccard: 0.45, minWrongCorrelation: 0.65 },
  );
  // Short essay ignored for text Jaccard, shared wrong answers detected
  assert.equal(matches.length, 1);
  assert.equal(matches[0].method, 'shared_wrong_answers');
  assert.equal(computeWrongAnswerCorrelation({ q1: 'a', q2: 'b' }, { q1: 'a', q2: 'c' }).score, 0.5);
});

test('resolveIntegrityCase blocks closing without written rationale', () => {
  const base: IntegrityCaseRecord = {
    id: 'c1',
    attemptId: 'att-1',
    examTitle: 'Mid-Term',
    studentName: 'Test Student',
    riskScore: 45,
    riskLevel: 'medium',
    status: 'open',
    breakdown: [],
    similaritySummary: null,
    deviceClass: 'desktop',
    decidedBy: null,
    decisionReason: '',
    decidedAtIso: null,
  };
  const rejected = resolveIntegrityCase(base, 'dismissed', 'proctor@lexicon.edu', 'ok', '2026-12-18T08:00:00Z');
  assert.equal(rejected.ok, false);

  const accepted = resolveIntegrityCase(
    base,
    'dismissed',
    'proctor@lexicon.edu',
    'Student confirmed OS update dialog triggered brief fullscreen exit.',
    '2026-12-18T08:00:00Z',
  );
  assert.equal(accepted.ok, true);
  assert.equal(accepted.updated?.status, 'dismissed');
});

test('manualGrading clamps rubric scores, flags inter-rater delta >= 2.0, and masks blind aliases', () => {
  const total = computeRubricTotal({
    task_response: 9, // clamped to 2.5
    coherence: -1, // clamped to 0
    lexical: 2.0,
    grammar: 2.0,
  });
  assert.equal(total.total, 6.5);
  assert.equal(total.maxTotal, 10);

  const agree = checkInterRaterAgreement(7.5, 9.5);
  assert.equal(agree.delta, 2.0);
  assert.equal(agree.needsAdjudication, true);

  const item: GradingQueueItem = {
    id: 'g1',
    attemptId: 'a1',
    studentName: 'Real Name',
    blindAlias: 'Candidate #Z9',
    questionId: 'Q-113',
    promptStem: 'Prompt',
    responseText: 'Essay',
    maxScore: 10,
    criterionScores: {},
    feedback: '',
    status: 'pending',
    secondRaterScore: null,
  };
  assert.equal(getVisibleCandidateName(item, true), 'Candidate #Z9');
  assert.equal(getVisibleCandidateName(item, false), 'Real Name');
});
