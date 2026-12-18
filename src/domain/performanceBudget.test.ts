import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePerformanceBudget } from './performanceBudget';

test('500 concurrent users on 45s sync stays within 130 req/60m budget', () => {
  const result = calculatePerformanceBudget({
    concurrentUsers: 500,
    examDurationMinutes: 60,
    syncIntervalSeconds: 45,
    startWindowSeconds: 60,
    submitWindowSeconds: 30,
    avgDeltaPayloadKb: 4,
    bundleSizeMb: 1.0,
  });
  assert.equal(result.requestsPerStudent, 88);
  assert.equal(result.exceedsRequestBudget, false);
  assert.equal(result.isEstimated, true);
  assert.ok(result.steadyStateRps > 10 && result.steadyStateRps < 20);
});

test('flags excessive polling when sync interval is too aggressive', () => {
  const result = calculatePerformanceBudget({
    concurrentUsers: 500,
    examDurationMinutes: 60,
    syncIntervalSeconds: 15,
    startWindowSeconds: 60,
    submitWindowSeconds: 30,
    avgDeltaPayloadKb: 4,
    bundleSizeMb: 1.0,
  });
  assert.equal(result.exceedsRequestBudget, true);
});
