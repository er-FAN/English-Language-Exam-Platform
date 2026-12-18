import { useMemo, useState } from 'react';
import { REPETITION_SAMPLE_POOL } from '../data/blueprintData';
import {
  applyCrossExamCooldown,
  solveConstrainedShuffle,
  type CooldownFallback,
} from '../domain/repetition';

export function RepetitionLabSection() {
  const [seed, setSeed] = useState(42);
  const [cooldownDays, setCooldownDays] = useState(30);
  const [cooldownExams, setCooldownExams] = useState(3);
  const [targetCount, setTargetCount] = useState(8);
  const [fallback, setFallback] = useState<CooldownFallback>('oldest_seen_first');
  const [noConsecutiveSkill, setNoConsecutiveSkill] = useState(true);
  const [noConsecutiveSubSkill, setNoConsecutiveSubSkill] = useState(true);
  const [noConsecutiveType, setNoConsecutiveType] = useState(true);
  const [noConsecutivePassage, setNoConsecutivePassage] = useState(true);

  const cooldownResult = useMemo(
    () =>
      applyCrossExamCooldown(REPETITION_SAMPLE_POOL, {
        cooldownDays,
        cooldownExams,
        targetCount,
        fallback,
      }),
    [cooldownDays, cooldownExams, targetCount, fallback],
  );

  const shuffleResult = useMemo(
    () =>
      solveConstrainedShuffle(
        cooldownResult.selected,
        { noConsecutiveSkill, noConsecutiveSubSkill, noConsecutiveType, noConsecutivePassage },
        seed,
      ),
    [
      cooldownResult.selected,
      noConsecutiveSkill,
      noConsecutiveSubSkill,
      noConsecutiveType,
      noConsecutivePassage,
      seed,
    ],
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Repetition-Control &amp; Constraint-Shuffle Lab
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Live execution of the deterministic Mulberry32 constraint solver (
          <code>src/domain/repetition.ts</code>). Adjust cooldown policy and adjacency rules to
          observe graceful pool-exhaustion fallbacks and violation reporting.
        </p>
      </div>

      <div className="grid gap-4 rounded-md border border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Seed
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 0)}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Cooldown Days
          <input
            type="number"
            min={0}
            max={365}
            value={cooldownDays}
            onChange={(e) => setCooldownDays(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Cooldown Exams
          <input
            type="number"
            min={0}
            max={20}
            value={cooldownExams}
            onChange={(e) => setCooldownExams(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Target Items
          <input
            type="number"
            min={2}
            max={REPETITION_SAMPLE_POOL.length}
            value={targetCount}
            onChange={(e) =>
              setTargetCount(
                Math.min(REPETITION_SAMPLE_POOL.length, Math.max(2, Number(e.target.value) || 2)),
              )
            }
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-700">
          Exhaustion Fallback
          <select
            value={fallback}
            onChange={(e) => setFallback(e.target.value as CooldownFallback)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
          >
            <option value="warn_admin">Warn Admin</option>
            <option value="oldest_seen_first">Oldest Seen First</option>
            <option value="relax_rule">Relax Rule</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-700">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={noConsecutiveSkill}
            onChange={(e) => setNoConsecutiveSkill(e.target.checked)}
            className="h-4 w-4 accent-blue-700"
          />
          No consecutive skill
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={noConsecutiveSubSkill}
            onChange={(e) => setNoConsecutiveSubSkill(e.target.checked)}
            className="h-4 w-4 accent-blue-700"
          />
          No consecutive sub-skill
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={noConsecutiveType}
            onChange={(e) => setNoConsecutiveType(e.target.checked)}
            className="h-4 w-4 accent-blue-700"
          />
          No consecutive type
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={noConsecutivePassage}
            onChange={(e) => setNoConsecutivePassage(e.target.checked)}
            className="h-4 w-4 accent-blue-700"
          />
          No consecutive passage
        </label>
        <button
          type="button"
          onClick={() => setSeed((s) => s + 1)}
          className="ms-auto rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
        >
          Next Seed
        </button>
      </div>

      <div className="flex flex-wrap gap-6 border-y border-slate-200 py-3 text-xs">
        <span>
          Satisfiable:{' '}
          <strong className={shuffleResult.satisfiable ? 'text-emerald-700' : 'text-amber-700'}>
            {shuffleResult.satisfiable ? 'Yes (0 violations)' : `No (${shuffleResult.violations.length} violation(s))`}
          </strong>
        </span>
        <span className="font-mono tabular-nums text-slate-600">
          Repair swaps: {shuffleResult.repairSwapsUsed}
        </span>
        <span className="font-mono tabular-nums text-slate-600">
          Selected: {shuffleResult.ordered.length} / {targetCount}
        </span>
        <span className="font-mono tabular-nums text-slate-600">
          Blocked by cooldown: {cooldownResult.excludedIds.length}
        </span>
      </div>

      {cooldownResult.warnings.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          {cooldownResult.warnings.join(' · ')}
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
            <tr>
              <th className="px-3 py-2 text-start whitespace-nowrap">Pos</th>
              <th className="px-3 py-2 text-start whitespace-nowrap">ID</th>
              <th className="px-3 py-2 text-start">Item</th>
              <th className="px-3 py-2 text-start whitespace-nowrap">Skill / Sub-skill</th>
              <th className="px-3 py-2 text-start whitespace-nowrap">Type</th>
              <th className="px-3 py-2 text-start whitespace-nowrap">Passage</th>
              <th className="px-3 py-2 text-start whitespace-nowrap">Last Seen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {shuffleResult.ordered.map((item, idx) => {
              const violation = shuffleResult.violations.find((v) => v.index === idx);
              return (
                <tr key={item.id} className={violation ? 'bg-amber-50/70' : ''}>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {item.id}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-800">
                    {item.label}
                    {violation && (
                      <span className="ms-2 text-[11px] font-medium text-amber-800">
                        Conflict: {violation.reasons.join(', ')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">
                    {item.skill} · {item.subSkill}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {item.typeKey}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {item.passageId ?? '—'}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                    {item.lastSeenDaysAgo === null
                      ? 'Never'
                      : `${item.lastSeenDaysAgo}d / ${item.lastSeenExamsAgo} ex`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
