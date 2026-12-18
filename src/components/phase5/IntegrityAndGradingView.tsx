import { useMemo, useState } from 'react';
import { Eye, EyeOff, Play, ShieldCheck } from 'lucide-react';
import {
  CASE_STATUS_LABELS,
  resolveIntegrityCase,
  type IntegrityCaseRecord,
  type IntegrityCaseStatus,
} from '../../domain/integrityCases';
import {
  checkInterRaterAgreement,
  computeRubricTotal,
  getVisibleCandidateName,
  IELTS_WRITING_RUBRIC,
  type GradingQueueItem,
} from '../../domain/manualGrading';
import {
  runSimilarityJob,
  type EssaySubmission,
  type SimilarityMatch,
} from '../../domain/similarity';

type Phase5Tab = 'cases' | 'similarity' | 'grading';

interface IntegrityAndGradingViewProps {
  readonly cases: readonly IntegrityCaseRecord[];
  readonly submissions: readonly EssaySubmission[];
  readonly gradingQueue: readonly GradingQueueItem[];
  readonly reviewerEmail: string;
  readonly canDecideIntegrity: boolean;
  readonly canGrade: boolean;
  readonly locale: 'en' | 'fa';
  readonly onUpdateCases: (
    next: IntegrityCaseRecord[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
  readonly onUpdateGradingQueue: (
    next: GradingQueueItem[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
}

export function IntegrityAndGradingView({
  cases,
  submissions,
  gradingQueue,
  reviewerEmail,
  canDecideIntegrity,
  canGrade,
  locale,
  onUpdateCases,
  onUpdateGradingQueue,
}: IntegrityAndGradingViewProps) {
  const [tab, setTab] = useState<Phase5Tab>('cases');

  // Integrity cases state
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id ?? '');
  const [decisionStatus, setDecisionStatus] = useState<IntegrityCaseStatus>('dismissed');
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionError, setDecisionError] = useState('');

  // Similarity job state
  const [minJaccard, setMinJaccard] = useState(0.5);
  const [scanMatches, setScanMatches] = useState<SimilarityMatch[] | null>(null);

  // Manual grading state
  const [doubleBlind, setDoubleBlind] = useState(true);
  const [selectedGradeId, setSelectedGradeId] = useState(gradingQueue[0]?.id ?? '');

  const selectedCase = cases.find((c) => c.id === selectedCaseId) ?? cases[0];
  const selectedGradeItem = gradingQueue.find((g) => g.id === selectedGradeId) ?? gradingQueue[0];

  const openCasesCount = useMemo(
    () => cases.filter((c) => c.status === 'open' || c.status === 'in_review').length,
    [cases],
  );
  const pendingGradesCount = useMemo(
    () => gradingQueue.filter((g) => g.status === 'pending').length,
    [gradingQueue],
  );

  const handleResolveCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setDecisionError('');
    const res = resolveIntegrityCase(
      selectedCase,
      decisionStatus,
      reviewerEmail,
      decisionReason,
      new Date().toISOString(),
    );
    if (!res.ok || !res.updated) {
      setDecisionError(res.error ?? 'Could not resolve case.');
      return;
    }
    const next = cases.map((c) => (c.id === selectedCase.id ? res.updated! : c));
    onUpdateCases(
      next,
      `integrity_case.${decisionStatus}`,
      selectedCase.id,
      `Marked case ${selectedCase.id} (${selectedCase.studentName}) as ${decisionStatus}: ${decisionReason.trim()}`,
    );
    setDecisionReason('');
  };

  const handleRunSimilarity = () => {
    const matches = runSimilarityJob(submissions, {
      minJaccard,
      minWrongCorrelation: 0.65,
    });
    setScanMatches(matches);
  };

  const handleCriterionChange = (item: GradingQueueItem, criterionId: string, val: number) => {
    const nextScores = { ...item.criterionScores, [criterionId]: val };
    const nextQueue = gradingQueue.map((g) =>
      g.id === item.id ? { ...g, criterionScores: nextScores } : g,
    );
    onUpdateGradingQueue(
      nextQueue,
      'grading.draft_updated',
      item.id,
      `Updated rubric criterion ${criterionId} on ${item.blindAlias}.`,
    );
  };

  const handleSaveFinalGrade = (item: GradingQueueItem) => {
    const { total, maxTotal } = computeRubricTotal(item.criterionScores);
    const nextQueue = gradingQueue.map((g) =>
      g.id === item.id ? { ...g, status: 'graded' as const } : g,
    );
    onUpdateGradingQueue(
      nextQueue,
      'grading.finalized',
      item.id,
      `Finalized rubric grade (${total}/${maxTotal}) for ${item.blindAlias} (${item.questionId}).`,
    );
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-700">
            Phase 5 · Risk Cases, Cross-Student Similarity &amp; Manual Grading
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {locale === 'fa' ? 'بررسی سلامت آزمون و نمره‌دهی دستی' : 'Integrity Cases & Manual Grading'}
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Review explainable risk breakdowns and similarity jobs, record mandatory human rationales,
            and score essays using double-blind rubrics with inter-rater alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('cases')}
            className={`whitespace-nowrap rounded px-3 py-1.5 font-medium ${
              tab === 'cases' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Integrity Cases ({openCasesCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('similarity')}
            className={`whitespace-nowrap rounded px-3 py-1.5 font-medium ${
              tab === 'similarity' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Similarity Jobs
          </button>
          <button
            type="button"
            onClick={() => setTab('grading')}
            className={`whitespace-nowrap rounded px-3 py-1.5 font-medium ${
              tab === 'grading' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Manual Grading ({pendingGradesCount})
          </button>
        </div>
      </section>

      {tab === 'cases' && selectedCase && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            {cases.map((c) => {
              const active = c.id === selectedCase.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCaseId(c.id);
                    setDecisionError('');
                  }}
                  className={`w-full rounded-md border p-4 text-start space-y-1 transition-colors ${
                    active ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{c.studentName}</span>
                    <span className="font-mono text-xs tabular-nums text-slate-700" dir="ltr">
                      {c.riskScore} / 100
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {c.riskLevel.toUpperCase()} · {c.deviceClass} · {CASE_STATUS_LABELS[c.status]}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-6 space-y-6 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {selectedCase.studentName} — {selectedCase.id}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedCase.examTitle} · Attempt {selectedCase.attemptId} · {selectedCase.deviceClass}
                </p>
              </div>
              <span className="text-xs font-medium text-slate-700">
                {CASE_STATUS_LABELS[selectedCase.status]}
              </span>
            </div>

            {selectedCase.similaritySummary && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                <strong className="font-semibold">Similarity Flag:</strong> {selectedCase.similaritySummary}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-900">Explainable Signal Breakdown (No Auto-Fail)</h3>
              <ul className="divide-y divide-slate-100 border-y border-slate-100 text-xs">
                {selectedCase.breakdown.map((b) => (
                  <li key={b.key} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">{b.labelEn}</span>
                      <span className="font-mono tabular-nums text-slate-700" dir="ltr">
                        +{b.awardedPoints} pts ({b.rawCount}× · {b.dampeningFactor}× factor)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{b.caveat}</p>
                  </li>
                ))}
              </ul>
            </div>

            {selectedCase.decidedBy && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">Recorded Human Decision</p>
                <p>
                  {CASE_STATUS_LABELS[selectedCase.status]} by <span className="font-mono">{selectedCase.decidedBy}</span>
                </p>
                <p className="text-slate-600">{selectedCase.decisionReason}</p>
              </div>
            )}

            <form onSubmit={handleResolveCase} className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />
                Record Final Human Decision
              </div>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <label className="space-y-1 sm:col-span-1">
                  <span className="font-medium text-slate-700">Outcome</span>
                  <select
                    value={decisionStatus}
                    onChange={(e) => setDecisionStatus(e.target.value as IntegrityCaseStatus)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="dismissed">Dismissed (No Action)</option>
                    <option value="in_review">Keep In Review</option>
                    <option value="confirmed_minor">Confirmed Minor</option>
                    <option value="confirmed_major">Confirmed Major</option>
                    <option value="reexam_required">Re-exam Required</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-medium text-slate-700">Written rationale (required, min 8 chars)</span>
                  <input
                    type="text"
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="Document evidence and human judgment..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </label>
              </div>
              {decisionError && (
                <p className="text-xs font-medium text-red-700" role="alert">
                  {decisionError}
                </p>
              )}
              <button
                type="submit"
                disabled={!canDecideIntegrity}
                className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Save Human Decision
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'similarity' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-md border border-slate-200 bg-slate-50/70 p-5">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-sm font-semibold text-slate-900">Deterministic Similarity Scan</h2>
              <p className="text-xs text-slate-600">
                Runs word 3-gram Jaccard overlap on written answers (≥ 8 words) and shared
                wrong-answer correlation on objective items.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Min Jaccard ({minJaccard.toFixed(2)})</span>
                <input
                  type="range"
                  min={0.3}
                  max={0.9}
                  step={0.05}
                  value={minJaccard}
                  onChange={(e) => setMinJaccard(Number(e.target.value))}
                  className="block w-36"
                />
              </label>
              <button
                type="button"
                onClick={handleRunSimilarity}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Run Similarity Scan
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full min-w-[680px] border-collapse text-start text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">Method</th>
                  <th className="px-4 py-2.5 text-start font-medium">Pair</th>
                  <th className="px-4 py-2.5 text-end font-medium">Score</th>
                  <th className="px-4 py-2.5 text-start font-medium">Shared Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {scanMatches === null ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      Click “Run Similarity Scan” to compare {submissions.length} submitted responses.
                    </td>
                  </tr>
                ) : scanMatches.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No pairs met the selected threshold ({minJaccard.toFixed(2)}).
                    </td>
                  </tr>
                ) : (
                  scanMatches.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-slate-700">{m.method}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {m.labelA} ↔ {m.labelB}
                      </td>
                      <td className="px-4 py-3 text-end font-mono font-semibold tabular-nums text-slate-900" dir="ltr">
                        {m.score.toFixed(3)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
                        {m.sharedSamples.slice(0, 3).join(' · ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'grading' && selectedGradeItem && (() => {
        const totals = computeRubricTotal(selectedGradeItem.criterionScores);
        const agreement = checkInterRaterAgreement(totals.total, selectedGradeItem.secondRaterScore);
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {gradingQueue.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGradeId(g.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                      g.id === selectedGradeItem.id
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {getVisibleCandidateName(g, doubleBlind)} · {g.status}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDoubleBlind((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {doubleBlind ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                {doubleBlind ? 'Double-Blind: ON' : 'Double-Blind: OFF'}
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4 lg:col-span-7">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">
                    {getVisibleCandidateName(selectedGradeItem, doubleBlind)}
                  </span>
                  <span className="font-mono">{selectedGradeItem.questionId}</span>
                </div>
                <p className="text-xs font-medium text-slate-700">{selectedGradeItem.promptStem}</p>
                <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {selectedGradeItem.responseText}
                </p>
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">IELTS Writing Rubric</h2>
                  <span className="font-mono text-base font-semibold tabular-nums text-slate-900" dir="ltr">
                    {totals.total} / {totals.maxTotal}
                  </span>
                </div>

                {agreement.hasSecondRater && (
                  <p
                    className={`rounded-md border px-3 py-2 text-xs ${
                      agreement.needsAdjudication
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Second rater: <span className="font-mono tabular-nums">{selectedGradeItem.secondRaterScore}</span> · Δ ={' '}
                    <span className="font-mono tabular-nums">{agreement.delta}</span>
                    {agreement.needsAdjudication ? ' — Adjudication recommended (≥ 2.0)' : ' — Within agreement'}
                  </p>
                )}

                <div className="space-y-3">
                  {IELTS_WRITING_RUBRIC.map((c) => (
                    <label key={c.id} className="block space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-700">{c.label}</span>
                        <span className="font-mono tabular-nums text-slate-600" dir="ltr">
                          {selectedGradeItem.criterionScores[c.id] ?? 0} / {c.maxPoints}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={c.maxPoints}
                        step={0.5}
                        disabled={!canGrade}
                        value={selectedGradeItem.criterionScores[c.id] ?? 0}
                        onChange={(e) => handleCriterionChange(selectedGradeItem, c.id, Number(e.target.value))}
                        className="w-full"
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={!canGrade}
                  onClick={() => handleSaveFinalGrade(selectedGradeItem)}
                  className="w-full whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Save Final Score ({totals.total} / {totals.maxTotal})
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
