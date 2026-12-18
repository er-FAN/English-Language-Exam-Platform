import { useEffect, useMemo, useRef, useState } from 'react';
import { CloudOff, Download, Play, Send, Wifi } from 'lucide-react';
import type { ExamDefinition, NavigationPolicy } from '../../domain/examBuilder';
import {
  buildPreDownloadedBundle,
  canNavigateToQuestion,
  computeRemainingServerMs,
  createAutosaveDelta,
  formatCountdown,
  gradeSubmittedAttempt,
  ingestAutosaveBatch,
  type AttemptGradingSummary,
  type AutosaveDelta,
  type PreDownloadedExamBundle,
  type ServerAnswerState,
} from '../../domain/examRunner';
import type { QuestionBankItem, StudentResponseValue } from '../../domain/questionTypes';
import {
  computeTypingStats,
  ingestTelemetryBatch,
  type TelemetryEvent,
  type TelemetryEventType,
} from '../../domain/telemetryIngest';
import { TelemetryIngestPanel } from './TelemetryIngestPanel';

interface ExamRunnerViewProps {
  readonly exams: readonly ExamDefinition[];
  readonly questions: readonly QuestionBankItem[];
  readonly locale: 'en' | 'fa';
  readonly onRecordAudit: (action: string, entityId: string, summary: string) => void;
}

const OFFLINE_QUEUE_KEY = 'lexicon_p4_offline_queue_v1';

function playAnnouncementChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Graceful no-op if audio blocked
  }
}

export function ExamRunnerView({ exams, questions, locale, onRecordAudit }: ExamRunnerViewProps) {
  const [runnerTab, setRunnerTab] = useState<'runner' | 'telemetry'>('runner');
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? '');
  const [navPolicyOverride, setNavPolicyOverride] = useState<NavigationPolicy>('free');

  const [bundle, setBundle] = useState<PreDownloadedExamBundle | null>(null);
  const [bundleItems, setBundleItems] = useState<QuestionBankItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isOffline, setIsOffline] = useState(false);

  const [draftResponses, setDraftResponses] = useState<Record<string, StudentResponseValue>>({});
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [offlineQueue, setOfflineQueue] = useState<AutosaveDelta[]>([]);
  const [serverAnswers, setServerAnswers] = useState<Record<string, ServerAnswerState>>({});
  const [seenAnswerKeys, setSeenAnswerKeys] = useState<Set<string>>(new Set());
  const [lastAutosaveStats, setLastAutosaveStats] = useState({ accepted: 0, duplicates: 0, staleIgnored: 0 });
  const [audioPlays, setAudioPlays] = useState<Record<string, number>>({});
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [submittedSummary, setSubmittedSummary] = useState<AttemptGradingSummary | null>(null);
  const [showBundleJson, setShowBundleJson] = useState(false);

  // Telemetry state
  const [telemetryEvents, setTelemetryEvents] = useState<readonly TelemetryEvent[]>([]);
  const [seenTelemetryKeys, setSeenTelemetryKeys] = useState<ReadonlySet<string>>(new Set());
  const [lastTelemetryStats, setLastTelemetryStats] = useState({ accepted: 0, duplicates: 0, rejected: 0 });
  const [deviceClass, setDeviceClass] = useState<'desktop' | 'mobile'>('desktop');
  const [lastBatch, setLastBatch] = useState<readonly TelemetryEvent[]>([]);
  const essayStartMsRef = useRef<number>(Date.now());
  const essayBackspaceRef = useRef<number>(0);

  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? exams[0];

  // Representative 6-item runner set covering MCQ, Fill Blank, TFNG, Listening, Short Answer, Writing
  const runnerSampleQuestions = useMemo(() => {
    const ids = ['Q-101', 'Q-103', 'Q-104', 'Q-111', 'Q-112', 'Q-113'];
    const found = ids.map((id) => questions.find((q) => q.id === id)).filter((q): q is QuestionBankItem => Boolean(q));
    return found.length > 0 ? found : questions.slice(0, 5);
  }, [questions]);

  useEffect(() => {
    if (!bundle || submittedSummary) return;
    const id = window.setInterval(() => {
      setRemainingMs(computeRemainingServerMs(bundle.expiresAtServerMs, Date.now(), clockOffsetMs));
    }, 500);
    return () => window.clearInterval(id);
  }, [bundle, clockOffsetMs, submittedSummary]);

  const emitTelemetry = (
    eventType: TelemetryEventType,
    meta?: Readonly<Record<string, number | boolean | string>>,
  ) => {
    const attemptId = bundle?.attemptId ?? 'preview-attempt';
    const evt: TelemetryEvent = {
      idempotencyKey: `tel:${attemptId}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`,
      attemptId,
      eventType,
      occurredAtClientMs: Date.now(),
      meta,
    };
    const batch = [evt];
    setLastBatch(batch);
    const res = ingestTelemetryBatch(telemetryEvents, seenTelemetryKeys, batch);
    setTelemetryEvents(res.storedEvents);
    setSeenTelemetryKeys(res.seenKeys);
    setLastTelemetryStats((prev) => ({
      accepted: prev.accepted + res.accepted,
      duplicates: prev.duplicates + res.duplicates,
      rejected: prev.rejected + res.rejected,
    }));
  };

  const handleDownloadBundle = async () => {
    if (!selectedExam) return;
    const serverNowMs = Date.now() + 2500; // Simulate slight server clock offset
    const offset = serverNowMs - Date.now();
    const attemptId = `att-${Date.now().toString(36)}`;
    const nextBundle = await buildPreDownloadedBundle({
      attemptId,
      examId: selectedExam.id,
      examTitle: selectedExam.title,
      variantLabel: 'A',
      navigationPolicy: navPolicyOverride,
      durationMinutes: selectedExam.durationMinutes,
      serverNowMs,
      bankItems: runnerSampleQuestions,
      jitterSeed: 1804,
    });
    setBundle(nextBundle);
    setBundleItems(runnerSampleQuestions);
    setClockOffsetMs(offset);
    setRemainingMs(computeRemainingServerMs(nextBundle.expiresAtServerMs, Date.now(), offset));
    setActiveIndex(0);
    setDraftResponses({});
    setRevisions({});
    setOfflineQueue([]);
    setServerAnswers({});
    setSeenAnswerKeys(new Set());
    setLastAutosaveStats({ accepted: 0, duplicates: 0, staleIgnored: 0 });
    setAudioPlays({});
    setSubmittedSummary(null);
    setShowBundleJson(false);
    essayStartMsRef.current = Date.now();
    essayBackspaceRef.current = 0;
    onRecordAudit(
      'attempt.bundle_downloaded',
      attemptId,
      `Pre-downloaded key-free bundle (${nextBundle.bundleSha256.slice(0, 12)}…) for ${selectedExam.title}.`,
    );
  };

  const persistQueueLocally = (queue: AutosaveDelta[]) => {
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleAnswerChange = (questionId: string, nextVal: StudentResponseValue) => {
    if (!bundle) return;
    setDraftResponses((prev) => ({ ...prev, [questionId]: nextVal }));
    const nextRev = (revisions[questionId] ?? 0) + 1;
    setRevisions((prev) => ({ ...prev, [questionId]: nextRev }));

    const delta = createAutosaveDelta(bundle.attemptId, questionId, nextRev, nextVal, Date.now());
    if (isOffline) {
      const nextQ = [...offlineQueue, delta];
      setOfflineQueue(nextQ);
      persistQueueLocally(nextQ);
    } else {
      const res = ingestAutosaveBatch(serverAnswers, seenAnswerKeys, [delta], Date.now() + clockOffsetMs);
      setServerAnswers(res.nextServerAnswers);
      setSeenAnswerKeys(res.nextSeenKeys);
      setLastAutosaveStats((prev) => ({
        accepted: prev.accepted + res.accepted,
        duplicates: prev.duplicates + res.duplicates,
        staleIgnored: prev.staleIgnored + res.staleIgnored,
      }));
    }
  };

  const handleFlushQueue = () => {
    if (offlineQueue.length === 0) return;
    const res = ingestAutosaveBatch(serverAnswers, seenAnswerKeys, offlineQueue, Date.now() + clockOffsetMs);
    setServerAnswers(res.nextServerAnswers);
    setSeenAnswerKeys(res.nextSeenKeys);
    setLastAutosaveStats((prev) => ({
      accepted: prev.accepted + res.accepted,
      duplicates: prev.duplicates + res.duplicates,
      staleIgnored: prev.staleIgnored + res.staleIgnored,
    }));
    setOfflineQueue([]);
    persistQueueLocally([]);
    setIsOffline(false);
    onRecordAudit(
      'attempt.offline_flushed',
      bundle?.attemptId ?? 'unknown',
      `Flushed offline queue: ${res.accepted} accepted, ${res.duplicates} duplicate(s), ${res.staleIgnored} stale skipped.`,
    );
  };

  const handleSubmitAttempt = () => {
    if (!bundle) return;
    // Merge any pending offline deltas before server-side grading if online
    let finalAnswers = serverAnswers;
    if (offlineQueue.length > 0 && !isOffline) {
      const flushed = ingestAutosaveBatch(serverAnswers, seenAnswerKeys, offlineQueue, Date.now() + clockOffsetMs);
      finalAnswers = flushed.nextServerAnswers;
      setServerAnswers(finalAnswers);
      setOfflineQueue([]);
      persistQueueLocally([]);
    }
    const summary = gradeSubmittedAttempt(bundleItems, finalAnswers);
    setSubmittedSummary(summary);
    onRecordAudit(
      'attempt.submitted',
      bundle.attemptId,
      `Submitted attempt (${summary.autoScore}/${summary.maxScore} auto-scored, ${summary.manualPendingCount} manual pending).`,
    );
  };

  const activeQuestion = bundle?.questions[activeIndex];
  const currentResp = activeQuestion ? (draftResponses[activeQuestion.id] ?? {}) : {};
  const essayText = currentResp.text ?? '';
  const essayWords = essayText.trim().length > 0 ? essayText.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-700">
            Phase 4 · Offline-Tolerant Exam Runner, Telemetry &amp; Ingest Pipeline
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {locale === 'fa' ? 'اجرای آزمون و خط لوله دریافت تله‌متری' : 'Exam Runner & Telemetry Ingest'}
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Pre-download key-free SHA-256 exam bundles, test server-authoritative timing and offline
            idempotent autosave queues, and inspect privacy-safe telemetry ingestion.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 text-xs">
          <button
            type="button"
            onClick={() => setRunnerTab('runner')}
            className={`whitespace-nowrap rounded px-3 py-1.5 font-medium ${
              runnerTab === 'runner' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Exam Runner
          </button>
          <button
            type="button"
            onClick={() => setRunnerTab('telemetry')}
            className={`whitespace-nowrap rounded px-3 py-1.5 font-medium ${
              runnerTab === 'telemetry' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Telemetry &amp; Ingest ({telemetryEvents.length})
          </button>
        </div>
      </section>

      {runnerTab === 'telemetry' && (
        <TelemetryIngestPanel
          events={telemetryEvents}
          lastIngestStats={lastTelemetryStats}
          deviceClass={deviceClass}
          onToggleDeviceClass={setDeviceClass}
          onEmitSignal={(type, meta) => emitTelemetry(type, meta)}
          onReplayLastBatch={() => {
            if (lastBatch.length === 0) return;
            const res = ingestTelemetryBatch(telemetryEvents, seenTelemetryKeys, lastBatch);
            setLastTelemetryStats((prev) => ({
              accepted: prev.accepted + res.accepted,
              duplicates: prev.duplicates + res.duplicates,
              rejected: prev.rejected + res.rejected,
            }));
          }}
          onAttemptForbiddenRawKeystroke={() => {
            const badEvt: TelemetryEvent = {
              idempotencyKey: `tel:bad:${Date.now().toString(36)}`,
              attemptId: bundle?.attemptId ?? 'preview-attempt',
              eventType: 'typing_stats',
              occurredAtClientMs: Date.now(),
              meta: { rawText: 'BLOCKED_SECRET_KEYSTROKE' },
            };
            const res = ingestTelemetryBatch(telemetryEvents, seenTelemetryKeys, [badEvt]);
            setLastTelemetryStats((prev) => ({
              accepted: prev.accepted + res.accepted,
              duplicates: prev.duplicates + res.duplicates,
              rejected: prev.rejected + res.rejected,
            }));
          }}
        />
      )}

      {runnerTab === 'runner' && !bundle && (
        <div className="max-w-2xl rounded-md border border-slate-200 bg-white p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">Pre-Download Key-Free Exam Bundle</h2>
            <p className="text-xs text-slate-600">
              Downloads a student-safe JSON bundle (zero answer keys or explanations) verified by
              SHA-256 digest before the exam clock starts. No camera, mic, or screen recording is
              ever requested.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Exam</span>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700">Navigation Policy</span>
              <select
                value={navPolicyOverride}
                onChange={(e) => setNavPolicyOverride(e.target.value as NavigationPolicy)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="free">Free navigation</option>
                <option value="forward_only">Forward-only (locked back)</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadBundle()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Pre-download Key-Free Bundle &amp; Start
          </button>
        </div>
      )}

      {runnerTab === 'runner' && bundle && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">{bundle.examTitle}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700" dir="ltr">
                Timer: <strong>{formatCountdown(remainingMs)}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-slate-600" dir="ltr">
                SHA-256: {bundle.bundleSha256.slice(0, 12)}…
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextOffline = !isOffline;
                  setIsOffline(nextOffline);
                  if (nextOffline) emitTelemetry('offline_gap', { simulated: true });
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 font-medium ${
                  isOffline
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {isOffline ? <CloudOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Wifi className="h-3.5 w-3.5" aria-hidden="true" />}
                {isOffline ? 'Offline Mode' : 'Simulate Offline'}
              </button>
              <button
                type="button"
                disabled={offlineQueue.length === 0}
                onClick={handleFlushQueue}
                className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Flush Queue ({offlineQueue.length})
              </button>
              <button
                type="button"
                onClick={() => setShowBundleJson((v) => !v)}
                className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                {showBundleJson ? 'Hide Bundle JSON' : 'Inspect Key-Free JSON'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
            <span>
              Autosave ingest: {lastAutosaveStats.accepted} accepted · {lastAutosaveStats.duplicates} dup · {lastAutosaveStats.staleIgnored} stale · Sync jitter {Math.round(bundle.jitterSyncDelayMs / 1000)}s
            </span>
            <span>Navigation: {bundle.navigationPolicy === 'forward_only' ? 'Forward-only' : 'Free'}</span>
          </div>

          {showBundleJson && (
            <pre
              dir="ltr"
              className="max-h-56 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-4 text-[11px] text-slate-100 font-mono"
            >
              {JSON.stringify(bundle, null, 2)}
            </pre>
          )}

          {submittedSummary ? (
            <div className="rounded-md border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Attempt Submitted — Server Grading Summary</h2>
                  <p className="text-xs text-slate-600">
                    Objective items scored strictly server-side; essays and hybrid responses queued for human graders.
                  </p>
                </div>
                <span className="font-mono text-lg font-semibold tabular-nums text-slate-900" dir="ltr">
                  {submittedSummary.autoScore} / {submittedSummary.maxScore}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {submittedSummary.perQuestion.map((q) => (
                  <div key={q.questionId} className="rounded-md border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">{q.questionId}</span>
                      <span className="font-mono tabular-nums text-slate-700" dir="ltr">
                        {q.needsManualReview ? 'Pending manual' : `${q.score} / ${q.maxScore}`}
                      </span>
                    </div>
                    <p className="text-slate-600">{q.feedback}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setRunnerTab('telemetry')}
                  className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Inspect Telemetry &amp; Risk Score
                </button>
                <button
                  type="button"
                  onClick={() => setBundle(null)}
                  className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Start New Sandbox Attempt
                </button>
              </div>
            </div>
          ) : (
            activeQuestion && (
              <div className="grid gap-6 lg:grid-cols-12">
                <aside className="rounded-md border border-slate-200 p-4 space-y-3 lg:col-span-3">
                  <p className="text-xs font-semibold text-slate-900">Questions</p>
                  <div className="grid grid-cols-3 gap-2">
                    {bundle.questions.map((q, idx) => {
                      const allowed = canNavigateToQuestion(bundle.navigationPolicy, activeIndex, idx, bundle.questions.length);
                      const answered = Boolean(draftResponses[q.id]);
                      return (
                        <button
                          key={q.id}
                          type="button"
                          disabled={!allowed}
                          onClick={() => setActiveIndex(idx)}
                          className={`rounded-md border py-2 font-mono text-xs tabular-nums transition-colors ${
                            idx === activeIndex
                              ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800'
                              : answered
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          } disabled:opacity-35 disabled:cursor-not-allowed`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={handleSubmitAttempt}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    Submit Attempt
                  </button>
                  {isOffline && (
                    <p className="text-[11px] text-amber-800">
                      Reconnect and flush queue before final submit.
                    </p>
                  )}
                </aside>

                <div className="rounded-md border border-slate-200 bg-white p-6 space-y-5 lg:col-span-9">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Item {activeIndex + 1} of {bundle.questions.length} · {activeQuestion.skill} · {activeQuestion.cefr}
                    </span>
                    <span className="font-mono tabular-nums" dir="ltr">
                      {activeQuestion.maxScore} pts
                    </span>
                  </div>

                  {activeQuestion.prompt.passageText && (
                    <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700 space-y-1">
                      {activeQuestion.prompt.passageTitle && (
                        <p className="font-semibold text-slate-900">{activeQuestion.prompt.passageTitle}</p>
                      )}
                      <p className="leading-relaxed">{activeQuestion.prompt.passageText}</p>
                    </div>
                  )}

                  <p className="text-sm font-medium text-slate-900 leading-relaxed">
                    {activeQuestion.prompt.stem}
                  </p>

                  {activeQuestion.typeKey === 'listening_group' && (
                    <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                      <button
                        type="button"
                        disabled={(audioPlays[activeQuestion.id] ?? 0) >= (activeQuestion.prompt.maxAudioPlays ?? 2)}
                        onClick={() => {
                          const next = (audioPlays[activeQuestion.id] ?? 0) + 1;
                          setAudioPlays((p) => ({ ...p, [activeQuestion.id]: next }));
                          playAnnouncementChime();
                          emitTelemetry('audio_play', { questionId: activeQuestion.id, playNumber: next });
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-45"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        {(audioPlays[activeQuestion.id] ?? 0) >= (activeQuestion.prompt.maxAudioPlays ?? 2)
                          ? 'Limit Reached'
                          : 'Play Clip'}
                      </button>
                      <span className="font-mono tabular-nums text-slate-700" dir="ltr">
                        Plays: {audioPlays[activeQuestion.id] ?? 0} / {activeQuestion.prompt.maxAudioPlays ?? 2} · no-seek
                      </span>
                    </div>
                  )}

                  {activeQuestion.prompt.options && (
                    <div className="space-y-2">
                      {activeQuestion.prompt.options.map((opt) => {
                        const checked = (currentResp.selectedIds ?? []).includes(opt.id);
                        return (
                          <label
                            key={opt.id}
                            className={`flex items-center gap-3 rounded-md border px-4 py-2.5 text-sm cursor-pointer ${
                              checked ? 'border-blue-600 bg-blue-50/50 text-slate-900' : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${activeQuestion.id}`}
                              checked={checked}
                              onChange={() => handleAnswerChange(activeQuestion.id, { selectedIds: [opt.id] })}
                            />
                            <span>{opt.text}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {activeQuestion.typeKey === 'tfng' && (
                    <div className="flex flex-wrap gap-2">
                      {(['true', 'false', 'not_given'] as const).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => handleAnswerChange(activeQuestion.id, { tfngValue: choice })}
                          className={`rounded-md border px-4 py-2 text-xs font-medium ${
                            currentResp.tfngValue === choice
                              ? 'border-blue-600 bg-blue-50 text-blue-900'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {choice.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  )}

                  {(activeQuestion.typeKey === 'fill_blank' || activeQuestion.typeKey === 'short_answer') && (
                    <input
                      type="text"
                      value={currentResp.text ?? ''}
                      onChange={(e) => handleAnswerChange(activeQuestion.id, { text: e.target.value })}
                      placeholder="Type your answer..."
                      className="w-full max-w-md rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  )}

                  {activeQuestion.typeKey === 'writing_essay' && (
                    <div className="space-y-2">
                      <textarea
                        rows={5}
                        value={essayText}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace') essayBackspaceRef.current += 1;
                        }}
                        onPaste={(e) => {
                          const len = e.clipboardData.getData('text').length;
                          if (len >= 80) emitTelemetry('paste_large', { charLen: len });
                        }}
                        onChange={(e) => {
                          const next = e.target.value;
                          handleAnswerChange(activeQuestion.id, { text: next });
                          if (next.length > 0 && next.length % 40 === 0) {
                            const stats = computeTypingStats({
                              charCount: next.length,
                              elapsedMs: Date.now() - essayStartMsRef.current,
                              backspaceCount: essayBackspaceRef.current,
                              maxBurstChars: 12,
                            });
                            emitTelemetry('typing_stats', {
                              wpm: stats.wordsPerMinute,
                              backspaceRatio: stats.backspaceRatio,
                            });
                          }
                        }}
                        placeholder="Write your essay response here (aggregate typing stats only — raw keystrokes are never stored)."
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                      <p className="text-xs text-slate-500 tabular-nums">
                        Words: {essayWords} / min {activeQuestion.prompt.minWords ?? 40}
                      </p>
                    </div>
                  )}

                  {activeQuestion.prompt.subQuestions?.map((sq) => (
                    <div key={sq.id} className="space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-xs font-medium text-slate-800">{sq.stem}</p>
                      <div className="space-y-1.5">
                        {sq.options.map((opt) => (
                          <label key={opt.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name={`sq-${activeQuestion.id}-${sq.id}`}
                              checked={currentResp.subResponses?.[sq.id] === opt.id}
                              onChange={() =>
                                handleAnswerChange(activeQuestion.id, {
                                  subResponses: { ...(currentResp.subResponses ?? {}), [sq.id]: opt.id },
                                })
                              }
                            />
                            <span>{opt.text}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      disabled={!canNavigateToQuestion(bundle.navigationPolicy, activeIndex, activeIndex - 1, bundle.questions.length)}
                      onClick={() => setActiveIndex((i) => i - 1)}
                      className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={activeIndex >= bundle.questions.length - 1}
                      onClick={() => setActiveIndex((i) => i + 1)}
                      className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
