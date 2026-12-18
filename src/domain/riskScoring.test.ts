import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RISK_POLICY,
  evaluateRiskScore,
  classifyRiskLevel,
} from './riskScoring';

test('single non-device signal never triggers high risk or auto-fail', () => {
  const result = evaluateRiskScore(
    { tab_switch: 20, paste_large: 0 },
    DEFAULT_RISK_POLICY,
  );
  assert.equal(result.totalScore, 30);
  assert.equal(result.riskLevel, 'medium');
  assert.equal(result.autoFailAllowed, false);
  assert.equal(result.singleSignalCanTriggerHigh, false);
  assert.equal(result.breakdown[0]?.wasCapped, true);
});

test('mobile dampening reduces notification-shade false-positive score below high threshold', () => {
  const desktop = evaluateRiskScore(
    { tab_switch: 3, fullscreen_exit: 2, copy_cut_attempt: 3 },
    { ...DEFAULT_RISK_POLICY, mobileMode: false },
  );
  const mobile = evaluateRiskScore(
    { tab_switch: 3, fullscreen_exit: 2, copy_cut_attempt: 3 },
    { ...DEFAULT_RISK_POLICY, mobileMode: true },
  );
  assert.ok(mobile.totalScore < desktop.totalScore);
  assert.equal(desktop.riskLevel, 'medium');
  assert.equal(mobile.riskLevel, 'low');
});

test('infeasible iOS screenshot signal is always ignored with zero points', () => {
  const result = evaluateRiskScore(
    { ios_screenshot: 10 },
    DEFAULT_RISK_POLICY,
  );
  assert.equal(result.totalScore, 0);
  assert.equal(result.riskLevel, 'low');
  assert.equal(result.breakdown.length, 0);
});

test('combined high-signal indicators escalate to high risk for human review', () => {
  const result = evaluateRiskScore(
    { paste_large: 2, typing_paste_ratio: 1, cross_student_similarity: 1 },
    DEFAULT_RISK_POLICY,
  );
  assert.equal(result.totalScore, 78);
  assert.equal(result.riskLevel, 'high');
  assert.equal(result.requiresHumanReview, true);
  assert.equal(result.autoFailAllowed, false);
});

test('classifyRiskLevel respects configured thresholds', () => {
  assert.equal(classifyRiskLevel(29.9, { mediumThreshold: 30, highThreshold: 60 }), 'low');
  assert.equal(classifyRiskLevel(30, { mediumThreshold: 30, highThreshold: 60 }), 'medium');
  assert.equal(classifyRiskLevel(60, { mediumThreshold: 30, highThreshold: 60 }), 'high');
});
