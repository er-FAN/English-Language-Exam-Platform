import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeItemPsychometrics,
  computeClassStats,
  exportItemAnalyticsCsv,
  projectStudentVisibleHistory,
} from './analytics';
import { SEED_ITEM_SAMPLES, SEED_STUDENT_HISTORY } from '../data/phase6Seed';

test('computeClassStats computes mean, median, stdDev, and pass rate accurately', () => {
  const stats = computeClassStats([50, 70, 80, 90, 100], 60);
  assert.equal(stats.count, 5);
  assert.equal(stats.mean, 78);
  assert.equal(stats.median, 80);
  assert.equal(stats.passRatePct, 80);
  assert.ok(stats.stdDev > 15);
});

test('analyzeItemPsychometrics flags negative discrimination, too easy, and too hard items', () => {
  const rows = SEED_ITEM_SAMPLES.map((s) => analyzeItemPsychometrics(s));
  const byId = new Map(rows.map((r) => [r.questionId, r]));
  assert.equal(byId.get('Q-101')?.flag, 'healthy');
  assert.equal(byId.get('Q-102')?.flag, 'too_easy');
  assert.equal(byId.get('Q-106')?.flag, 'negative_discrimination');
  assert.equal(byId.get('Q-109')?.flag, 'too_hard');
});

test('projectStudentVisibleHistory strictly hides scores under never and pending after_grading policies', () => {
  const sara = projectStudentVisibleHistory(SEED_STUDENT_HISTORY, 'st-101');
  assert.equal(sara.length, 3);
  assert.equal(sara[2].visibility, 'released');
  assert.equal(sara[2].scorePct, 88);

  const mina = projectStudentVisibleHistory(SEED_STUDENT_HISTORY, 'st-103');
  assert.equal(mina[1].visibility, 'pending_grading');
  assert.equal(mina[1].scorePct, null);

  const reza = projectStudentVisibleHistory(SEED_STUDENT_HISTORY, 'st-102');
  assert.equal(reza[0].visibility, 'withheld');
  assert.equal(reza[0].scorePct, null);
});

test('exportItemAnalyticsCsv produces formula-safe CSV headers and rows', () => {
  const csv = exportItemAnalyticsCsv([
    {
      questionId: '=SUM(A1)',
      skill: 'grammar',
      cefr: 'B2',
      attemptsCount: 10,
      difficultyP: 0.5,
      discriminationD: 0.4,
      flag: 'healthy',
      recommendation: 'OK',
    },
  ]);
  assert.ok(csv.includes('"\'=SUM(A1)"'));
});
