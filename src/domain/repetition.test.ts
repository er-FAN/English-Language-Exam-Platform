import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCrossExamCooldown,
  solveConstrainedShuffle,
  type ExamQuestionItem,
} from './repetition';

const SAMPLE_ITEMS: ExamQuestionItem[] = [
  { id: 'Q1', label: 'Q1', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: 5, lastSeenExamsAgo: 1 },
  { id: 'Q2', label: 'Q2', skill: 'vocabulary', subSkill: 'collocations', typeKey: 'fill_blank', passageId: null, cefr: 'B1', lastSeenDaysAgo: 45, lastSeenExamsAgo: 5 },
  { id: 'Q3', label: 'Q3', skill: 'reading', subSkill: 'inference', typeKey: 'tfng', passageId: 'P1', cefr: 'B2', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  { id: 'Q4', label: 'Q4', skill: 'listening', subSkill: 'detail', typeKey: 'mcq', passageId: 'L1', cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  { id: 'Q5', label: 'Q5', skill: 'grammar', subSkill: 'conditionals', typeKey: 'transform', passageId: null, cefr: 'B2', lastSeenDaysAgo: 12, lastSeenExamsAgo: 2 },
  { id: 'Q6', label: 'Q6', skill: 'writing', subSkill: 'essay', typeKey: 'essay', passageId: null, cefr: 'B2', lastSeenDaysAgo: 60, lastSeenExamsAgo: 7 },
];

test('solveConstrainedShuffle is deterministic for the same seed', () => {
  const rules = {
    noConsecutiveSkill: true,
    noConsecutiveSubSkill: true,
    noConsecutiveType: true,
    noConsecutivePassage: true,
  };
  const first = solveConstrainedShuffle(SAMPLE_ITEMS, rules, 42);
  const second = solveConstrainedShuffle(SAMPLE_ITEMS, rules, 42);
  assert.deepEqual(first.ordered.map((i) => i.id), second.ordered.map((i) => i.id));
  assert.equal(first.satisfiable, true);
  assert.equal(first.violations.length, 0);
});

test('solveConstrainedShuffle degrades gracefully when constraints are unsatisfiable', () => {
  const grammarOnly: ExamQuestionItem[] = [
    { id: 'G1', label: 'G1', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
    { id: 'G2', label: 'G2', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
    { id: 'V1', label: 'V1', skill: 'vocabulary', subSkill: 'idioms', typeKey: 'fill_blank', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  ];
  const result = solveConstrainedShuffle(
    grammarOnly,
    { noConsecutiveSkill: true, noConsecutiveSubSkill: true, noConsecutiveType: true, noConsecutivePassage: true },
    99,
  );
  assert.equal(result.ordered.length, 3);
  assert.equal(result.satisfiable, true);
});

test('solveConstrainedShuffle reports violations when no valid permutation exists', () => {
  const impossible: ExamQuestionItem[] = [
    { id: 'G1', label: 'G1', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
    { id: 'G2', label: 'G2', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  ];
  const result = solveConstrainedShuffle(
    impossible,
    { noConsecutiveSkill: true, noConsecutiveSubSkill: true, noConsecutiveType: true, noConsecutivePassage: true },
    7,
  );
  assert.equal(result.satisfiable, false);
  assert.equal(result.violations.length, 1);
});

test('applyCrossExamCooldown respects warn_admin and oldest_seen_first fallbacks', () => {
  const warn = applyCrossExamCooldown(SAMPLE_ITEMS, {
    cooldownDays: 30,
    cooldownExams: 3,
    targetCount: 5,
    fallback: 'warn_admin',
  });
  assert.equal(warn.selected.length, 4);
  assert.equal(warn.usedFallback, true);
  assert.equal(warn.warnings.length, 1);

  const oldest = applyCrossExamCooldown(SAMPLE_ITEMS, {
    cooldownDays: 30,
    cooldownExams: 3,
    targetCount: 5,
    fallback: 'oldest_seen_first',
  });
  assert.equal(oldest.selected.length, 5);
  assert.equal(oldest.selected[4]?.id, 'Q5');
});
