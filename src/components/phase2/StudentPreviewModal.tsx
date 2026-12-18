import { useState } from 'react';
import { Volume2, X } from 'lucide-react';
import {
  DEFAULT_QUESTION_TYPE_REGISTRY,
  toStudentSafeQuestion,
  type GradeOutcome,
  type QuestionBankItem,
  type StudentResponseValue,
} from '../../domain/questionTypes';

interface StudentPreviewModalProps {
  readonly item: QuestionBankItem;
  readonly onClose: () => void;
}

/** Synthesize a short pleasant chime so listening play-count enforcement works offline in preview. */
function playPreviewTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignore audio context block in headless contexts.
  }
}

export function StudentPreviewModal({ item, onClose }: StudentPreviewModalProps) {
  const safe = toStudentSafeQuestion(item);
  const plugin = DEFAULT_QUESTION_TYPE_REGISTRY.get(item.typeKey);

  const [response, setResponse] = useState<StudentResponseValue>({
    orderedIds: safe.prompt.sequenceItems?.map((s) => s.id).reverse(),
  });
  const [audioPlays, setAudioPlays] = useState(0);
  const [outcome, setOutcome] = useState<GradeOutcome | null>(null);
  const [showSafeJson, setShowSafeJson] = useState(false);

  const maxPlays = safe.prompt.maxAudioPlays ?? 2;
  const wordCount = (response.text ?? '').trim().split(/\s+/).filter(Boolean).length;

  const moveOrder = (index: number, delta: -1 | 1) => {
    const current = [...(response.orderedIds ?? safe.prompt.sequenceItems?.map((s) => s.id) ?? [])];
    const target = index + delta;
    if (target < 0 || target >= current.length) return;
    const tmp = current[index];
    current[index] = current[target];
    current[target] = tmp;
    setResponse((prev) => ({ ...prev, orderedIds: current }));
  };

  const handleGrade = () => {
    if (!plugin) return;
    setOutcome(plugin.grade(item.prompt, item.answerKey, response, item.maxScore));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${item.id} as student`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-md border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="space-y-0.5">
            <p className="font-mono text-xs text-blue-700">
              Key-Free Student Projection · {safe.id} · {safe.typeKey} · {safe.cefr}
            </p>
            <h2 className="text-base font-semibold text-slate-900">
              {plugin?.labelEn ?? safe.typeKey} ({safe.maxScore} pts · {safe.scoringMode})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4" dir="ltr">
          {safe.prompt.passageText && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-1">
              {safe.prompt.passageTitle && (
                <p className="text-xs font-semibold text-slate-800">{safe.prompt.passageTitle}</p>
              )}
              <p className="text-sm leading-relaxed text-slate-700">{safe.prompt.passageText}</p>
            </div>
          )}

          {safe.typeKey === 'listening_group' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900">{safe.prompt.audioLabel}</p>
                <p className="text-[11px] text-slate-500">
                  Seeking disabled · Plays used: <strong className="font-mono tabular-nums">{audioPlays} / {maxPlays}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={audioPlays >= maxPlays}
                onClick={() => {
                  setAudioPlays((c) => c + 1);
                  playPreviewTone();
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-300"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {audioPlays >= maxPlays ? 'Limit Reached' : 'Play Clip'}
              </button>
            </div>
          )}

          <p className="text-sm font-medium text-slate-900 leading-relaxed">
            {safe.prompt.stem}
            {safe.prompt.keyWord && (
              <span className="ms-2 font-mono text-xs font-semibold text-blue-800">
                [{safe.prompt.keyWord}]
              </span>
            )}
          </p>

          {safe.typeKey === 'mcq_single' && (
            <div className="space-y-2">
              {(safe.prompt.options ?? []).map((opt) => (
                <label key={opt.id} className="flex cursor-pointer items-center gap-2.5 rounded border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                  <input
                    type="radio"
                    name={`preview-${safe.id}`}
                    checked={response.selectedIds?.[0] === opt.id}
                    onChange={() => setResponse({ selectedIds: [opt.id] })}
                    className="accent-blue-700"
                  />
                  <span>{opt.text}</span>
                </label>
              ))}
            </div>
          )}

          {safe.typeKey === 'mcq_multi' && (
            <div className="space-y-2">
              {(safe.prompt.options ?? []).map((opt) => {
                const picked = new Set(response.selectedIds ?? []);
                return (
                  <label key={opt.id} className="flex cursor-pointer items-center gap-2.5 rounded border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={picked.has(opt.id)}
                      onChange={() => {
                        const next = new Set(picked);
                        if (next.has(opt.id)) next.delete(opt.id);
                        else next.add(opt.id);
                        setResponse({ selectedIds: Array.from(next) });
                      }}
                      className="accent-blue-700"
                    />
                    <span>{opt.text}</span>
                  </label>
                );
              })}
            </div>
          )}

          {safe.typeKey === 'tfng' && (
            <div className="flex flex-wrap gap-2">
              {(['true', 'false', 'not_given'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setResponse({ tfngValue: val })}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize ${
                    response.tfngValue === val
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {val.replace('_', ' ')}
                </button>
              ))}
            </div>
          )}

          {(safe.typeKey === 'fill_blank' ||
            safe.typeKey === 'word_formation' ||
            safe.typeKey === 'error_correction' ||
            safe.typeKey === 'short_answer') && (
            <input
              type="text"
              placeholder="Type your answer..."
              value={response.text ?? ''}
              onChange={(e) => setResponse({ text: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          )}

          {safe.typeKey === 'writing_essay' && (
            <div className="space-y-1">
              <textarea
                rows={4}
                placeholder="Write your response..."
                value={response.text ?? ''}
                onChange={(e) => setResponse({ text: e.target.value })}
                className="w-full rounded-md border border-slate-300 p-3 text-sm focus:border-blue-700 focus:outline-none"
              />
              <p className="font-mono text-xs tabular-nums text-slate-500">
                Words: {wordCount} (target {safe.prompt.minWords ?? 0}–{safe.prompt.maxWords ?? 250})
              </p>
            </div>
          )}

          {safe.typeKey === 'cloze' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(safe.prompt.blanks ?? []).map((b, i) => (
                <label key={b.id} className="space-y-1 text-xs font-medium text-slate-700">
                  Blank [{i + 1}]
                  <select
                    value={response.blankValues?.[b.id] ?? ''}
                    onChange={(e) =>
                      setResponse((prev) => ({
                        ...prev,
                        blankValues: { ...prev.blankValues, [b.id]: e.target.value },
                      }))
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="">Select…</option>
                    {(b.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

          {safe.typeKey === 'matching' && (
            <div className="space-y-2">
              {(safe.prompt.pairsLeft ?? []).map((left) => (
                <div key={left.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 p-2.5 text-xs">
                  <span className="font-medium text-slate-900">{left.text}</span>
                  <select
                    value={response.pairSelections?.[left.id] ?? ''}
                    onChange={(e) =>
                      setResponse((prev) => ({
                        ...prev,
                        pairSelections: { ...prev.pairSelections, [left.id]: e.target.value },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="">Match…</option>
                    {(safe.prompt.pairsRight ?? []).map((r) => (
                      <option key={r.id} value={r.id}>{r.text}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {safe.typeKey === 'ordering' && (
            <div className="space-y-2">
              {(response.orderedIds ?? []).map((id, idx) => {
                const entry = safe.prompt.sequenceItems?.find((s) => s.id === id);
                return (
                  <div key={id} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs">
                    <span>
                      <strong className="font-mono text-slate-500 me-2">{idx + 1}.</strong>
                      {entry?.text}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => moveOrder(idx, -1)}
                        className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveOrder(idx, 1)}
                        className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(safe.typeKey === 'reading_group' || safe.typeKey === 'listening_group') && (
            <div className="space-y-3">
              {(safe.prompt.subQuestions ?? []).map((sq) => (
                <div key={sq.id} className="rounded border border-slate-200 p-3 space-y-2">
                  <p className="text-xs font-medium text-slate-900">{sq.stem}</p>
                  <div className="space-y-1.5">
                    {sq.options.map((opt) => (
                      <label key={opt.id} className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="radio"
                          name={`sub-${sq.id}`}
                          checked={response.subResponses?.[sq.id] === opt.id}
                          onChange={() =>
                            setResponse((prev) => ({
                              ...prev,
                              subResponses: { ...prev.subResponses, [sq.id]: opt.id },
                            }))
                          }
                          className="accent-blue-700"
                        />
                        <span>{opt.text}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowSafeJson((v) => !v)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {showSafeJson ? 'Hide' : 'Inspect'} Key-Free JSON
          </button>
          <button
            type="button"
            onClick={handleGrade}
            className="rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            Test Server-Side Grading
          </button>
        </div>

        {outcome && (
          <div
            role="status"
            className={`rounded-md border p-3 text-xs space-y-1 ${
              outcome.status === 'correct'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : outcome.status === 'partial' || outcome.status === 'pending_manual'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            <p className="font-semibold">
              Score: {outcome.score} / {outcome.maxScore} ({outcome.status.replace('_', ' ')})
            </p>
            <p>{outcome.feedback}</p>
            {item.explanation && (
              <p className="text-[11px] opacity-90">Explanation (admin only): {item.explanation}</p>
            )}
          </div>
        )}

        {showSafeJson && (
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] text-slate-100"
          >
            {JSON.stringify(safe, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
