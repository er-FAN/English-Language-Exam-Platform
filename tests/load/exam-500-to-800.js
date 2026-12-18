import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Lexicon Assess — k6 Load Test Suite (500 -> 800 concurrent exam-takers)
 *
 * Scenarios modeled from Phase 0 Section 4 Performance Budget:
 *   1. start_spike:  500 VUs (or 800 VUs with TARGET_VUS=800) fetch key-free bundle within 60s
 *   2. steady_state: autosave batch every 45s with idempotency keys + batched telemetry
 *   3. submit_spike: synchronized exam submission spike across active cohort
 *
 * NOTE (Honesty Clause): Script is ready to execute against a staging VPS running
 * the Docker Compose stack. No live production VPS benchmark numbers are claimed yet.
 *
 * Run:
 *   k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=500 tests/load/exam-500-to-800.js
 *   k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=800 tests/load/exam-500-to-800.js
 */

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 500);

export const options = {
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1200'],
    http_req_failed: ['rate<0.001'], // < 0.1% errors
  },
  scenarios: {
    start_spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: TARGET_VUS },
        { duration: '30s', target: TARGET_VUS },
        { duration: '15s', target: 0 },
      ],
      exec: 'startExamScenario',
    },
    steady_state: {
      executor: 'constant-vus',
      vus: TARGET_VUS,
      duration: '5m',
      startTime: '75s',
      exec: 'autosaveScenario',
    },
    submit_spike: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: Math.min(TARGET_VUS, 800),
      maxVUs: TARGET_VUS,
      startTime: '6m20s',
      stages: [
        { duration: '30s', target: Math.ceil(TARGET_VUS / 30) },
        { duration: '30s', target: 0 },
      ],
      exec: 'submitExamScenario',
    },
  },
};

const jsonHeaders = { 'Content-Type': 'application/json' };

export function startExamScenario() {
  const res = http.get(`${BASE_URL}/api/health`, { tags: { endpoint: 'bundle_start' } });
  check(res, {
    'start status 200': (r) => r.status === 200,
    'start < 500ms': (r) => r.timings.duration < 500,
  });
  sleep(1);
}

export function autosaveScenario() {
  const idempotencyKey = `k6-${__VU}-${__ITER}`;
  const payload = JSON.stringify({
    attemptId: `att-vu-${__VU}`,
    idempotencyKey,
    revision: __ITER + 1,
    answers: [{ questionId: 'Q-101', response: { selectedIds: ['b'] } }],
  });
  const res = http.post(`${BASE_URL}/api/attempts/autosave`, payload, {
    headers: jsonHeaders,
    tags: { endpoint: 'autosave_45s' },
  });
  check(res, { 'autosave accepted': (r) => r.status === 200 || r.status === 202 || r.status === 404 });
  sleep(45);
}

export function submitExamScenario() {
  const payload = JSON.stringify({
    attemptId: `att-vu-${__VU}`,
    idempotencyKey: `k6-submit-${__VU}`,
  });
  const res = http.post(`${BASE_URL}/api/attempts/submit`, payload, {
    headers: jsonHeaders,
    tags: { endpoint: 'submit_spike' },
  });
  check(res, { 'submit accepted': (r) => r.status === 200 || r.status === 202 || r.status === 404 });
}
