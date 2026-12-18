/**
 * Analytical performance budget calculator for capacity planning.
 * All outputs are estimates until verified by k6 load tests in Phase 7 (Honesty Clause §13).
 */

export interface CapacityInput {
  readonly concurrentUsers: number;
  readonly examDurationMinutes: number;
  readonly syncIntervalSeconds: number;
  readonly startWindowSeconds: number;
  readonly submitWindowSeconds: number;
  readonly avgDeltaPayloadKb: number;
  readonly bundleSizeMb: number;
}

export interface CapacityEstimate {
  readonly requestsPerStudent: number;
  readonly exceedsRequestBudget: boolean;
  readonly steadyStateRps: number;
  readonly startSpikeRps: number;
  readonly submitSpikeRps: number;
  readonly totalBandwidthGb: number;
  readonly dbWritesPerAttempt: number;
  readonly isEstimated: true;
}

export const MAX_REQUESTS_PER_60M_BUDGET = 130;

/**
 * Compute estimated RPS, bandwidth, and per-attempt request budgets.
 * Includes precheck (2), bundle (1), start (1), audio logs (~2), beacon (1), and submit (1).
 */
export function calculatePerformanceBudget(input: CapacityInput): CapacityEstimate {
  const fixedRequests = 8;
  const durationSeconds = input.examDurationMinutes * 60;
  const syncCount = Math.ceil(durationSeconds / input.syncIntervalSeconds);
  const requestsPerStudent = syncCount + fixedRequests;

  const steadyStateRps = Math.round((input.concurrentUsers / input.syncIntervalSeconds) * 10) / 10;
  const startSpikeRps = Math.round(((input.concurrentUsers * 2) / input.startWindowSeconds) * 10) / 10;
  const submitSpikeRps = Math.round(((input.concurrentUsers * 1.5) / input.submitWindowSeconds) * 10) / 10;

  const perUserMb = input.bundleSizeMb + (syncCount * input.avgDeltaPayloadKb) / 1024;
  const totalBandwidthGb = Math.round(((perUserMb * input.concurrentUsers) / 1024) * 100) / 100;

  return {
    requestsPerStudent,
    exceedsRequestBudget: requestsPerStudent > MAX_REQUESTS_PER_60M_BUDGET,
    steadyStateRps,
    startSpikeRps,
    submitSpikeRps,
    totalBandwidthGb,
    dbWritesPerAttempt: syncCount + 2,
    isEstimated: true,
  };
}
