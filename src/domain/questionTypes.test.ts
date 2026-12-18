import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_QUESTION_TYPE_REGISTRY,
  findDuplicateQuestions,
  levenshteinDistance,
  toStudentSafeQuestion,
  type QuestionBankItem,
} from './questionTypes';

const ALL_PLUGINS = DEFAULT_QUESTION_TYPE_REGISTRY.list();

test('contract: every registered plugin strips answerKey and grades empty response cleanly', () => {
  assert.ok(ALL_PLUGINS.length >= 12);

  for (const plugin of ALL_PLUGINS) {
    const sample: QuestionBankItem = {
      id: `q-${plugin.typeKey}`,
      typeKey: plugin.typeKey,
      skill: 'grammar',
      subSkill: 'general',
      cefr: 'B1',
      difficultyEst: 0.5,
      tags: [],
      versionNum: 1,
      status: 'approved',
      author: 'test',
      maxScore: 4,
      prompt: {
        stem: `Sample prompt for ${plugin.typeKey}`,
        options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }],
        blanks: [{ id: 'b1' }],
        pairsLeft: [{ id: 'l1', text: 'L1' }, { id: 'l2', text: 'L2' }],
        pairsRight: [{ id: 'r1', text: 'R1' }, { id: 'r2', text: 'R2' }],
        sequenceItems: [{ id: 's1', text: 'S1' }, { id: 's2', text: 'S2' }],
        subQuestions: [{ id: 'sq1', stem: 'Sub', options: [{ id: 'a', text: 'A' }] }],
        maxAudioPlays: 2,
        noSeek: true,
      },
      answerKey: {
        correctOptionIds: ['a'],
        tfngValue: 'true',
        acceptedAnswers: ['answer'],
        blankAnswers: { b1: ['go'] },
        pairMap: { l1: 'r1', l2: 'r2' },
        orderedIds: ['s1', 's2'],
        subAnswers: { sq1: 'a' },
        keywords: ['keyword'],
      },
      explanation: 'SECRET EXPLANATION',
      updatedAtIso: '2026-12-18T00:00:00.000Z',
    };

    assert.equal(plugin.validatePrompt(sample.prompt), null, `${plugin.typeKey} prompt should be valid`);

    // Key-free projection invariant (never leaks answerKey or explanation)
    const safe = toStudentSafeQuestion(sample);
    const serialized = JSON.stringify(safe);
    assert.equal('answerKey' in safe, false);
    assert.equal(serialized.includes('SECRET EXPLANATION'), false);

    // Score bounds invariant on empty response
    const outcome = plugin.grade(sample.prompt, sample.answerKey, {}, sample.maxScore);
    assert.equal(outcome.score, 0, `${plugin.typeKey} empty response must score 0`);
    assert.ok(outcome.score >= 0 && outcome.score <= outcome.maxScore);
  }
});

test('fill_blank grading supports case normalization and Levenshtein spelling tolerance', () => {
  const plugin = DEFAULT_QUESTION_TYPE_REGISTRY.get('fill_blank')!;
  assert.equal(levenshteinDistance('environment', 'enviroment'), 1);

  const exact = plugin.grade(
    { stem: 'Protect the ___.' },
    { acceptedAnswers: ['environment'], maxTypoDistance: 1 },
    { text: '  ENVIRONMENT ' },
    2,
  );
  assert.equal(exact.score, 2);

  const typo = plugin.grade(
    { stem: 'Protect the ___.' },
    { acceptedAnswers: ['environment'], maxTypoDistance: 1 },
    { text: 'enviroment' },
    2,
  );
  assert.equal(typo.score, 2);

  const wrong = plugin.grade(
    { stem: 'Protect the ___.' },
    { acceptedAnswers: ['environment'], maxTypoDistance: 1 },
    { text: 'economy' },
    2,
  );
  assert.equal(wrong.score, 0);
});

test('mcq_multi awards partial credit and ordering scores exact positions', () => {
  const multi = DEFAULT_QUESTION_TYPE_REGISTRY.get('mcq_multi')!;
  const partial = multi.grade(
    { stem: 'Pick verbs' },
    { correctOptionIds: ['a', 'b'] },
    { selectedIds: ['a'] },
    4,
  );
  assert.equal(partial.score, 2);
  assert.equal(partial.status, 'partial');

  const ordering = DEFAULT_QUESTION_TYPE_REGISTRY.get('ordering')!;
  const ord = ordering.grade(
    { stem: 'Order steps' },
    { orderedIds: ['1', '2', '3'] },
    { orderedIds: ['1', '3', '2'] },
    3,
  );
  assert.equal(ord.score, 1);
  assert.equal(ord.status, 'partial');
});

test('short_answer uses hybrid keyword grading and writing_essay queues manual review', () => {
  const short = DEFAULT_QUESTION_TYPE_REGISTRY.get('short_answer')!;
  const res = short.grade(
    { stem: 'Explain greenhouse effect' },
    { keywords: ['carbon', 'heat'] },
    { text: 'Trapped heat raises temperature' },
    4,
  );
  assert.equal(res.score, 2);
  assert.equal(res.status, 'pending_manual');

  const essay = DEFAULT_QUESTION_TYPE_REGISTRY.get('writing_essay')!;
  const essayRes = essay.grade(
    { stem: 'Write an essay', minWords: 50 },
    {},
    { text: 'Cities benefit greatly from green spaces.' },
    10,
  );
  assert.equal(essayRes.status, 'pending_manual');
  assert.ok(essayRes.feedback.includes('Below minimum'));
});

test('findDuplicateQuestions catches identical normalized stems', () => {
  const base: QuestionBankItem = {
    id: 'q1',
    typeKey: 'mcq_single',
    skill: 'grammar',
    subSkill: 'tenses',
    cefr: 'B1',
    difficultyEst: 0.5,
    tags: [],
    versionNum: 1,
    status: 'draft',
    author: 'a',
    maxScore: 1,
    prompt: { stem: 'She ___ to London yesterday?' },
    answerKey: {},
    explanation: '',
    updatedAtIso: '2026-12-18T00:00:00.000Z',
  };
  const dups = findDuplicateQuestions([
    base,
    { ...base, id: 'q2', prompt: { stem: 'she   to london yesterday' } },
  ]);
  assert.deepEqual(dups, [['q1', 'q2']]);
});
