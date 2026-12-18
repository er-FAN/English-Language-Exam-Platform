import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_QUESTIONS } from '../data/phase2Seed';
import {
  generateExamVariants,
  resolveStudentExamPolicy,
  validateExamDefinition,
  type ExamAssignment,
  type ExamDefinition,
} from './examBuilder';

const BASE_EXAM: ExamDefinition = {
  id: 'exam-test-1',
  title: 'Mid-Term English Checkpoint',
  description: 'Balanced grammar, vocab, reading, and writing.',
  status: 'scheduled',
  startsAtIso: '2026-12-20T06:00:00.000Z',
  endsAtIso: '2026-12-22T18:00:00.000Z',
  durationMinutes: 60,
  attemptsAllowed: 1,
  shuffleQuestions: true,
  shuffleOptions: true,
  navigationPolicy: 'free',
  resultsPolicy: 'after_grading',
  integrityPolicy: {
    flagTabSwitches: true,
    flagPasteBurst: true,
    flagWindowBlur: true,
    allowCopyPaste: false,
    riskReviewThreshold: 30,
  },
  cooldownDays: 30,
  cooldownExams: 2,
  cooldownFallback: 'warn_admin',
  adjacencyRules: {
    noConsecutiveSkill: true,
    noConsecutiveSubSkill: true,
    noConsecutiveType: true,
    noConsecutivePassage: true,
  },
  variantBaseSeed: 20261218,
  sections: [
    {
      id: 'sec-obj',
      title: 'Objective Items',
      instructions: 'Complete all items.',
      timeLimitMinutes: 40,
      rules: [
        { id: 'r1', skill: 'grammar', cefr: 'B2', typeKey: 'any', count: 1, pointsPerItem: 2 },
        { id: 'r2', skill: 'vocabulary', cefr: 'B2', typeKey: 'any', count: 2, pointsPerItem: 2 },
        { id: 'r3', skill: 'reading', cefr: 'B2', typeKey: 'any', count: 1, pointsPerItem: 4 },
      ],
    },
    {
      id: 'sec-writ',
      title: 'Writing Task',
      instructions: 'Respond with examples.',
      timeLimitMinutes: 20,
      rules: [
        { id: 'r4', skill: 'writing', cefr: 'C1', typeKey: 'writing_essay', count: 1, pointsPerItem: 10 },
      ],
    },
  ],
  updatedAtIso: '2026-12-18T08:00:00.000Z',
};

test('validateExamDefinition catches inverted scheduling windows and empty rules', () => {
  const invalid: ExamDefinition = {
    ...BASE_EXAM,
    title: 'Hi',
    startsAtIso: '2026-12-25T10:00:00.000Z',
    endsAtIso: '2026-12-20T10:00:00.000Z',
    sections: [],
  };
  const errs = validateExamDefinition(invalid);
  assert.ok(errs.length >= 3);
});

test('generateExamVariants is deterministic for the same seed and computes difficulty balance', () => {
  const first = generateExamVariants(BASE_EXAM, SEED_QUESTIONS, []);
  const second = generateExamVariants(BASE_EXAM, SEED_QUESTIONS, []);
  assert.equal(first.variants.length, 3);
  assert.deepEqual(first.variants[0].questionIds, second.variants[0].questionIds);
  assert.equal(first.variants[0].totalPoints, 20);
  assert.ok(first.difficultySpread <= 0.15);
  assert.equal(first.variants[0].satisfiable, true);
});

test('cross-exam cooldown excludes recently seen items and surfaces warning under warn_admin', () => {
  const exposures = [
    { questionId: 'Q-101', lastSeenDaysAgo: 5, lastSeenExamsAgo: 1 },
  ];
  const res = generateExamVariants(BASE_EXAM, SEED_QUESTIONS, exposures);
  const vA = res.variants[0];
  assert.ok(vA.excludedByCooldown.includes('Q-101'));
  assert.equal(vA.satisfiable, false);
  assert.ok(vA.warnings.some((w) => w.includes('Pool exhausted')));
});

test('resolveStudentExamPolicy applies highest class + individual override accommodations', () => {
  const assignments: ExamAssignment[] = [
    {
      id: 'a1',
      examId: BASE_EXAM.id,
      targetType: 'class',
      targetId: 'cls-ielts-a',
      targetLabel: 'IELTS Academic Cohort A',
      extraTimeMinutes: 0,
      extraAttempts: 0,
      accommodations: '',
      createdAtIso: '2026-12-18T08:00:00.000Z',
    },
    {
      id: 'a2',
      examId: BASE_EXAM.id,
      targetType: 'student',
      targetId: 'st-102',
      targetLabel: 'Reza Moradi',
      extraTimeMinutes: 15,
      extraAttempts: 1,
      accommodations: 'Extended time (+15m)',
      createdAtIso: '2026-12-18T08:05:00.000Z',
    },
  ];
  const s1 = resolveStudentExamPolicy(BASE_EXAM, assignments, 'st-101', ['cls-ielts-a']);
  assert.equal(s1.isAssigned, true);
  assert.equal(s1.totalDurationMinutes, 60);
  assert.equal(s1.maxAttempts, 1);

  const s2 = resolveStudentExamPolicy(BASE_EXAM, assignments, 'st-102', ['cls-ielts-a']);
  assert.equal(s2.totalDurationMinutes, 75);
  assert.equal(s2.maxAttempts, 2);
  assert.deepEqual(s2.accommodations, ['Extended time (+15m)']);

  const sUnassigned = resolveStudentExamPolicy(BASE_EXAM, assignments, 'st-999', ['cls-other']);
  assert.equal(sUnassigned.isAssigned, false);
});
