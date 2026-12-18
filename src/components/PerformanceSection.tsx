import { useMemo, useState } from 'react';
import { CONTAINER_BUDGET } from '../data/blueprintData';
import { calculatePerformanceBudget } from '../domain/performanceBudget';
import type { CopyBundle } from '../data/i18n';

interface PerformanceSectionProps {
  readonly copy: CopyBundle;
}

export function PerformanceSection({ copy }: PerformanceSectionProps) {
  const [concurrentUsers, setConcurrentUsers] = useState(500);
  const [syncIntervalSeconds, setSyncIntervalSeconds] = useState(45);
  const [bundleSizeMb, setBundleSizeMb] = useState(1.0);

  const estimate = useMemo(
    () =>
      calculatePerformanceBudget({
        concurrentUsers,
        examDurationMinutes: 60,
        syncIntervalSeconds,
        startWindowSeconds: 60,
        submitWindowSeconds: 30,
        avgDeltaPayloadKb: 4,
        bundleSizeMb,
      }),
    [concurrentUsers, syncIntervalSeconds, bundleSizeMb],
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Performance Budget &amp; Capacity Model
          </h1>
          <span className="text-xs font-medium text-amber-700">{copy.estimatedTag}</span>
        </div>
        <p className="max-w-3xl text-sm text-slate-600">
          All numbers below are analytical engineering estimates derived from the Phase 0 request
          budget. They are not treated as verified facts until measured by <code>k6</code> in Phase
          7.
        </p>
      </div>

      <div className="grid gap-4 rounded-md border border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Concurrent Exam-Takers</span>
          <div className="flex items-center gap-2">
            {[500, 800].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setConcurrentUsers(v)}
                className={`rounded px-3 py-1.5 font-mono text-xs font-medium tabular-nums border ${
                  concurrentUsers === v
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {v} VUs
              </button>
            ))}
          </div>
        </div>

        <label className="space-y-1 text-xs font-medium text-slate-700">
          Sync Interval: <span className="font-mono tabular-nums">{syncIntervalSeconds}s</span> (±25% jitter)
          <input
            type="range"
            min={15}
            max={60}
            step={5}
            value={syncIntervalSeconds}
            onChange={(e) => setSyncIntervalSeconds(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700">
          Bundle Size (Brotli): <span className="font-mono tabular-nums">{bundleSizeMb.toFixed(1)} MB</span>
          <input
            type="range"
            min={0.3}
            max={2.0}
            step={0.1}
            value={bundleSizeMb}
            onChange={(e) => setBundleSizeMb(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
      </div>

      <section className="grid grid-cols-2 gap-6 border-y border-slate-200 py-6 lg:grid-cols-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Requests / Student / 60m</p>
          <p
            className={`font-mono text-2xl font-semibold tabular-nums ${
              estimate.exceedsRequestBudget ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {estimate.requestsPerStudent}
          </p>
          <p className="text-xs text-slate-500">
            {estimate.exceedsRequestBudget ? 'Exceeds ≤ 130 target' : 'Within ≤ 130 budget'}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Steady-State RPS (est.)</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {estimate.steadyStateRps}
          </p>
          <p className="text-xs text-slate-500">Target 10–20 RPS @ 500</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Start / Submit Spike (est.)</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {estimate.startSpikeRps} / {estimate.submitSpikeRps}
          </p>
          <p className="text-xs text-slate-500">RPS · Queued submit</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Total Exam Egress (est.)</p>
          <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {estimate.totalBandwidthGb} GB
          </p>
          <p className="text-xs text-slate-500">
            {estimate.dbWritesPerAttempt} DB writes / attempt
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Container CPU &amp; Memory Budget (4 vCPU / 8 GB NVMe Host)
        </h2>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Container</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">CPU Limit</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">RAM Res / Limit</th>
                <th className="px-4 py-2.5 text-start">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CONTAINER_BUDGET.map((row) => (
                <tr key={row.name}>
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {row.name}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {row.cpu}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {row.ram}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{row.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
