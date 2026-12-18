import { useMemo, useState } from 'react';
import {
  DEFAULT_RISK_POLICY,
  SIGNAL_CATALOG,
  evaluateRiskScore,
  type SignalEventCounts,
} from '../domain/riskScoring';
import type { Locale } from '../data/i18n';

interface RiskLabProps {
  readonly locale: Locale;
}

const PRESETS: Record<string, { label: string; mobileMode: boolean; counts: SignalEventCounts }> = {
  clean: {
    label: 'Reset (Clean Attempt)',
    mobileMode: false,
    counts: {},
  },
  mobileShade: {
    label: 'Mobile Notification Shade FP',
    mobileMode: true,
    counts: { tab_switch: 3, fullscreen_exit: 2, copy_cut_attempt: 3, devtools_heuristic: 1 },
  },
  suspiciousEssay: {
    label: 'Large Paste + Similarity',
    mobileMode: false,
    counts: { paste_large: 2, typing_paste_ratio: 1, cross_student_similarity: 1 },
  },
};

export function RiskLabSection({ locale }: RiskLabProps) {
  const [counts, setCounts] = useState<SignalEventCounts>({ tab_switch: 2, paste_large: 1 });
  const [mobileMode, setMobileMode] = useState(false);

  const result = useMemo(
    () => evaluateRiskScore(counts, { ...DEFAULT_RISK_POLICY, mobileMode }),
    [counts, mobileMode],
  );

  const adjustCount = (key: string, delta: number) => {
    setCounts((prev) => ({
      ...prev,
      [key]: Math.max(0, (prev[key] ?? 0) + delta),
    }));
  };

  const applyPreset = (presetKey: string) => {
    const preset = PRESETS[presetKey];
    if (!preset) return;
    setMobileMode(preset.mobileMode);
    setCounts(preset.counts);
  };

  const levelStyles =
    result.riskLevel === 'high'
      ? 'text-red-700'
      : result.riskLevel === 'medium'
        ? 'text-amber-700'
        : 'text-emerald-700';

  return (
    <div className="space-y-8">
      <div className="space-y-2" dir="ltr">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Explainable Risk Scoring Simulator
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Live execution of the Phase 0 pure scoring engine (<code>src/domain/riskScoring.ts</code>
          ). Every signal is capped so no single non-device client event can trigger a high-risk
          flag or auto-fail.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={mobileMode}
            onChange={(e) => setMobileMode(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-blue-700"
          />
          Mobile noise dampening (0.65×)
        </label>
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          <div className="hidden sm:grid sm:grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600">
            <span className="col-span-6">Signal</span>
            <span className="col-span-2 whitespace-nowrap">Weight / Cap</span>
            <span className="col-span-2 whitespace-nowrap">Reliability</span>
            <span className="col-span-2 text-end whitespace-nowrap">Count</span>
          </div>
          {SIGNAL_CATALOG.map((sig) => {
            const count = counts[sig.key] ?? 0;
            const isInfeasible = sig.reliability === 'infeasible';
            return (
              <div
                key={sig.key}
                className={`flex flex-col gap-3 p-4 sm:grid sm:grid-cols-12 sm:items-center sm:gap-3 ${
                  isInfeasible ? 'bg-slate-50/70 opacity-75' : ''
                }`}
              >
                <div className="sm:col-span-6 space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    {locale === 'fa' ? sig.labelFa : sig.labelEn}
                  </p>
                  <p dir="ltr" className="text-[11px] leading-relaxed text-slate-500 text-start">
                    {sig.falsePositiveRisk}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4 sm:contents">
                  <div className="flex items-center gap-3 text-xs sm:contents">
                    <span
                      dir="ltr"
                      className="sm:col-span-2 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap"
                    >
                      {sig.defaultWeight} / {sig.cap}
                    </span>
                    <span className="sm:col-span-2 text-xs text-slate-600 whitespace-nowrap capitalize">
                      {sig.reliability}
                    </span>
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isInfeasible || count === 0}
                      onClick={() => adjustCount(sig.key, -1)}
                      aria-label={`Decrease ${sig.labelEn}`}
                      className="h-8 w-8 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {count}
                    </span>
                    <button
                      type="button"
                      disabled={isInfeasible}
                      onClick={() => adjustCount(sig.key, 1)}
                      aria-label={`Increase ${sig.labelEn}`}
                      className="h-8 w-8 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-20 self-start">
          <div className="rounded-md border border-slate-200 p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-500">Computed Risk Score</span>
              <span className={`text-xs font-semibold uppercase ${levelStyles}`}>
                {result.riskLevel} risk
              </span>
            </div>
            <div className="flex items-baseline gap-2" dir="ltr">
              <span className="font-mono text-4xl font-semibold tabular-nums text-slate-900">
                {result.totalScore}
              </span>
              <span className="font-mono text-sm text-slate-400">/ 100</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded bg-slate-100">
              <div
                className={`h-full transition-all duration-200 ${
                  result.riskLevel === 'high'
                    ? 'bg-red-600'
                    : result.riskLevel === 'medium'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.min(100, result.totalScore)}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs">
              <div>
                <p className="text-slate-500">Human Review</p>
                <p className="font-semibold text-slate-900">
                  {result.requiresHumanReview ? 'Required (Queue)' : 'Not Required'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Auto-Fail Allowed</p>
                <p className="font-semibold text-slate-900">Never (Policy Invariant)</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Explainable Breakdown</h2>
            {result.breakdown.length === 0 ? (
              <p className="rounded-md border border-slate-200 p-4 text-xs text-slate-500">
                No active signals. Increase any event count to inspect weighted points and
                false-positive caveats.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {result.breakdown.map((item) => (
                  <li key={item.key} className="p-3 space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">
                        {locale === 'fa' ? item.labelFa : item.labelEn} × {item.rawCount}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        +{item.awardedPoints} pts
                        {item.wasCapped ? ` (cap ${item.cap})` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {item.dampeningFactor < 1 ? 'Mobile 0.65× dampening applied · ' : ''}
                      {item.caveat}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
