import { useMemo } from 'react';
import {
  evaluateTelemetryRisk,
  type TelemetryEvent,
  type TelemetryEventType,
} from '../../domain/telemetryIngest';

interface TelemetryIngestPanelProps {
  readonly events: readonly TelemetryEvent[];
  readonly lastIngestStats: {
    readonly accepted: number;
    readonly duplicates: number;
    readonly rejected: number;
  };
  readonly deviceClass: 'desktop' | 'mobile';
  readonly onToggleDeviceClass: (next: 'desktop' | 'mobile') => void;
  readonly onEmitSignal: (type: TelemetryEventType, meta?: Readonly<Record<string, number | boolean | string>>) => void;
  readonly onReplayLastBatch: () => void;
  readonly onAttemptForbiddenRawKeystroke: () => void;
}

export function TelemetryIngestPanel({
  events,
  lastIngestStats,
  deviceClass,
  onToggleDeviceClass,
  onEmitSignal,
  onReplayLastBatch,
  onAttemptForbiddenRawKeystroke,
}: TelemetryIngestPanelProps) {
  const evaluation = useMemo(
    () => evaluateTelemetryRisk(events, deviceClass),
    [events, deviceClass],
  );

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Privacy-Safe Telemetry Signals</h2>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onToggleDeviceClass('desktop')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium ${
                  deviceClass === 'desktop' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => onToggleDeviceClass('mobile')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium ${
                  deviceClass === 'mobile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Mobile (0.65×)
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-600">
            Zero camera, microphone, or screen-recording permissions. Raw keystrokes and pasted text
            are strictly rejected by the ingest schema — only summary counts and typing cadence stats
            are stored.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onEmitSignal('tab_switch', { source: 'visibilitychange' })}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Simulate Tab Switch
            </button>
            <button
              type="button"
              onClick={() => onEmitSignal('paste_large', { charLen: 142 })}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Simulate Large Paste (142c)
            </button>
            <button
              type="button"
              onClick={() => onEmitSignal('fullscreen_exit')}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Simulate Fullscreen Exit
            </button>
            <button
              type="button"
              onClick={() => onEmitSignal('devtools_heuristic')}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              DevTools Heuristic (Weak)
            </button>
            <button
              type="button"
              onClick={onReplayLastBatch}
              className="whitespace-nowrap rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100"
            >
              Replay Last Batch (Idempotency)
            </button>
            <button
              type="button"
              onClick={onAttemptForbiddenRawKeystroke}
              className="whitespace-nowrap rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100"
            >
              Test Raw Keystroke Block
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 text-xs">
            <div>
              <p className="text-slate-500">Accepted (Unique)</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {lastIngestStats.accepted}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Duplicates Skipped</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {lastIngestStats.duplicates}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Schema Rejected</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {lastIngestStats.rejected}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-5 space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Explainable Risk Score</h2>
            <span className="font-mono text-xs font-semibold text-slate-700" dir="ltr">
              {evaluation.riskLevel.toUpperCase()} · {evaluation.totalScore} / 100
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Human review required for medium/high risk; automatic failure is permanently disabled.
            iOS screenshot detection is always disabled (weight 0).
          </p>
          {evaluation.breakdown.length === 0 ? (
            <p className="border-t border-slate-200 pt-3 text-xs text-slate-500">
              No integrity signals recorded for this attempt yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
              {evaluation.breakdown.map((row) => (
                <li key={row.key} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{row.labelEn}</span>
                    <span className="font-mono tabular-nums text-slate-700" dir="ltr">
                      +{row.awardedPoints} pts ({row.rawCount}×)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{row.caveat}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full min-w-[640px] border-collapse text-start text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2.5 text-start font-medium">Event Type</th>
              <th className="px-4 py-2.5 text-start font-medium">Idempotency Key</th>
              <th className="px-4 py-2.5 text-start font-medium">Metadata (No Raw Text)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {events.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                  No telemetry events ingested yet. Switch tabs or click a signal button above to inspect ingest behavior.
                </td>
              </tr>
            ) : (
              events
                .slice()
                .reverse()
                .slice(0, 12)
                .map((evt) => (
                  <tr key={evt.idempotencyKey} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-900">{evt.eventType}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600" dir="ltr">
                      {evt.idempotencyKey}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-500" dir="ltr">
                      {evt.meta ? JSON.stringify(evt.meta) : '{}'}
                    </td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
