import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Eye, Plus, ShieldAlert } from 'lucide-react';
import {
  DEFAULT_QUESTION_TYPE_REGISTRY,
  OUT_OF_SCOPE_QUESTION_TYPES,
  exportQuestionBankJson,
  findDuplicateQuestions,
  type CefrGrade,
  type QuestionBankItem,
  type QuestionStatus,
  type SkillCategory,
} from '../../domain/questionTypes';
import { validateMediaMagicBytes, type MediaValidationResult } from '../../domain/mediaValidation';
import { StudentPreviewModal } from './StudentPreviewModal';

interface QuestionBankViewProps {
  readonly questions: readonly QuestionBankItem[];
  readonly canWrite: boolean;
  readonly onUpdateQuestions: (
    next: QuestionBankItem[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
}

export function QuestionBankView({
  questions,
  canWrite,
  onUpdateQuestions,
}: QuestionBankViewProps) {
  const plugins = useMemo(() => DEFAULT_QUESTION_TYPE_REGISTRY.list(), []);

  const [query, setQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState<'all' | SkillCategory>('all');
  const [cefrFilter, setCefrFilter] = useState<'all' | CefrGrade>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | QuestionStatus>('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [previewItem, setPreviewItem] = useState<QuestionBankItem | null>(null);
  const [showAuthor, setShowAuthor] = useState(false);

  // Author form state
  const [newType, setNewType] = useState('mcq_single');
  const [newSkill, setNewSkill] = useState<SkillCategory>('grammar');
  const [newCefr, setNewCefr] = useState<CefrGrade>('B1');
  const [newStem, setNewStem] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [authorError, setAuthorError] = useState<string | null>(null);

  // Media magic-byte checker state
  const [mediaCheck, setMediaCheck] = useState<MediaValidationResult | null>(null);

  const duplicateGroups = useMemo(() => findDuplicateQuestions(questions), [questions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return questions.filter((item) => {
      if (skillFilter !== 'all' && item.skill !== skillFilter) return false;
      if (cefrFilter !== 'all' && item.cefr !== cefrFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.typeKey !== typeFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.prompt.stem.toLowerCase().includes(q) ||
        item.subSkill.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [questions, query, skillFilter, cefrFilter, statusFilter, typeFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkAddTag = () => {
    const cleaned = bulkTag.trim().toLowerCase().replace(/\s+/g, '-');
    if (!cleaned || selectedIds.length === 0) return;
    const targets = new Set(selectedIds);
    const next = questions.map((item) =>
      targets.has(item.id)
        ? { ...item, tags: Array.from(new Set([...item.tags, cleaned])) }
        : item,
    );
    onUpdateQuestions(
      next,
      'question.bulk_tagged',
      `count-${selectedIds.length}`,
      `Added tag "${cleaned}" to ${selectedIds.length} question(s).`,
    );
    setBulkTag('');
    setSelectedIds([]);
  };

  const handleCycleStatus = (item: QuestionBankItem) => {
    const order: QuestionStatus[] = ['draft', 'approved', 'retired'];
    const nextStatus = order[(order.indexOf(item.status) + 1) % order.length];
    const next = questions.map((q) =>
      q.id === item.id
        ? { ...q, status: nextStatus, versionNum: q.versionNum + 1, updatedAtIso: new Date().toISOString() }
        : q,
    );
    onUpdateQuestions(
      next,
      'question.status_changed',
      item.id,
      `Moved ${item.id} to ${nextStatus} (v${item.versionNum + 1}).`,
    );
  };

  const handleCreateQuestion = (e: FormEvent) => {
    e.preventDefault();
    setAuthorError(null);
    const plugin = DEFAULT_QUESTION_TYPE_REGISTRY.get(newType);
    if (!plugin) return;

    const prompt =
      newType === 'mcq_single' || newType === 'mcq_multi'
        ? {
            stem: newStem.trim(),
            options: [
              { id: 'a', text: 'Option A' },
              { id: 'b', text: 'Option B' },
              { id: 'c', text: 'Option C' },
              { id: 'd', text: 'Option D' },
            ],
          }
        : { stem: newStem.trim() };

    const validationError = plugin.validatePrompt(prompt);
    if (validationError) {
      setAuthorError(validationError);
      return;
    }

    const id = `Q-${Math.floor(200 + Math.random() * 700)}`;
    const created: QuestionBankItem = {
      id,
      typeKey: newType,
      skill: newSkill,
      subSkill: 'authored',
      cefr: newCefr,
      difficultyEst: 0.5,
      tags: ['authored'],
      versionNum: 1,
      status: 'draft',
      author: 'author@lexicon.edu',
      maxScore: 2,
      prompt,
      answerKey:
        newType === 'mcq_single'
          ? { correctOptionIds: ['a'] }
          : { acceptedAnswers: [newAnswer.trim() || 'sample'] },
      explanation: newExplanation.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    onUpdateQuestions(
      [created, ...questions],
      'question.created',
      id,
      `Authored ${newType} draft ${id}.`,
    );
    setNewStem('');
    setNewAnswer('');
    setNewExplanation('');
    setShowAuthor(false);
  };

  const handleFileCheck = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.slice(0, 16).arrayBuffer();
    setMediaCheck(validateMediaMagicBytes(new Uint8Array(buffer), file.size));
  };

  const handleSpoofTest = () => {
    const fakeMp3 = new TextEncoder().encode('<script>alert("xss")</script>');
    setMediaCheck(validateMediaMagicBytes(fakeMp3, fakeMp3.length));
  };

  const handleExportJson = () => {
    const content = exportQuestionBankJson(filtered);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'question-bank-qti-lite.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Question Bank &amp; Plugin Registry
          </h1>
          <p className="text-sm text-slate-600">
            {plugins.length} active question type plugins registered (Open/Closed). Speaking is
            explicitly out of scope (no microphone permissions).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export QTI-lite JSON
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAuthor((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Author Question
            </button>
          )}
        </div>
      </div>

      {duplicateGroups.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Duplicate normalized stem(s) detected:{' '}
          <strong className="font-mono">{duplicateGroups.map((g) => g.join(' ↔ ')).join(', ')}</strong>
        </div>
      )}

      {showAuthor && (
        <form onSubmit={handleCreateQuestion} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-3">
          {authorError && <p className="sm:col-span-3 text-xs text-red-700">{authorError}</p>}
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Plugin Type
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {plugins.map((p) => (
                <option key={p.typeKey} value={p.typeKey}>{p.labelEn} ({p.scoringMode})</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Skill
            <select
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value as SkillCategory)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {(['grammar', 'vocabulary', 'reading', 'listening', 'writing'] as const).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            CEFR Level
            <select
              value={newCefr}
              onChange={(e) => setNewCefr(e.target.value as CefrGrade)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {(['A2', 'B1', 'B2', 'C1'] as const).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-3">
            Question Stem (English)
            <input
              required
              dir="ltr"
              placeholder="e.g., By next year, she ___ her degree."
              value={newStem}
              onChange={(e) => setNewStem(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Accepted Answer (text types)
            <input
              dir="ltr"
              value={newAnswer}
              onChange={(e) => setNewAnswer(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
            Explanation (isolated from student view)
            <input
              dir="ltr"
              value={newExplanation}
              onChange={(e) => setNewExplanation(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="sm:col-span-3 flex gap-2">
            <button type="submit" className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              Save Draft v1
            </button>
            <button type="button" onClick={() => setShowAuthor(false)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search stem, ID, tag..."
          aria-label="Search questions"
          className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-1.5 text-xs"
        />
        <select value={skillFilter} onChange={(e) => setSkillFilter(e.target.value as 'all' | SkillCategory)} aria-label="Filter by skill" className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All Skills</option>
          {(['grammar', 'vocabulary', 'reading', 'listening', 'writing'] as const).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={cefrFilter} onChange={(e) => setCefrFilter(e.target.value as 'all' | CefrGrade)} aria-label="Filter by CEFR" className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All CEFR</option>
          {(['A2', 'B1', 'B2', 'C1'] as const).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | QuestionStatus)} aria-label="Filter by status" className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All Status</option>
          <option value="draft">draft</option>
          <option value="approved">approved</option>
          <option value="retired">retired</option>
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by question type" className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
          <option value="all">All 13 Types</option>
          {plugins.map((p) => (
            <option key={p.typeKey} value={p.typeKey}>{p.labelEn}</option>
          ))}
        </select>
      </div>

      {canWrite && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
          <span className="font-medium text-blue-900">{selectedIds.length} selected:</span>
          <input
            type="text"
            placeholder="Tag slug (e.g., midterm)"
            value={bulkTag}
            onChange={(e) => setBulkTag(e.target.value)}
            className="rounded border border-blue-300 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={handleBulkAddTag}
            className="rounded bg-blue-700 px-2.5 py-1 font-medium text-white hover:bg-blue-800"
          >
            Apply Tag
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5 text-start w-8">Sel</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">ID / Ver</th>
              <th className="px-3 py-2.5 text-start">Prompt &amp; Tags</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Type / Mode</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Meta</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Status</th>
              <th className="px-3 py-2.5 text-end whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((item) => {
              const plugin = DEFAULT_QUESTION_TYPE_REGISTRY.get(item.typeKey);
              return (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      aria-label={`Select ${item.id}`}
                      className="h-3.5 w-3.5 accent-blue-700"
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap text-slate-900">
                    {item.id} <span className="text-slate-400">v{item.versionNum}</span>
                  </td>
                  <td className="px-3 py-2.5 max-w-md" dir="ltr">
                    <p className="text-slate-900 line-clamp-2">{item.prompt.stem}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.tags.join(' · ')}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <p className="font-medium text-slate-800">{plugin?.labelEn ?? item.typeKey}</p>
                    <p className="font-mono text-[11px] text-slate-500">{plugin?.scoringMode}</p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                    {item.skill} · {item.cefr} · p={item.difficultyEst.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap font-medium capitalize">
                    <span
                      className={
                        item.status === 'approved'
                          ? 'text-emerald-700'
                          : item.status === 'draft'
                            ? 'text-amber-700'
                            : 'text-slate-400'
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-end whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Eye className="h-3 w-3" />
                      Preview
                    </button>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleCycleStatus(item)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Cycle Status
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="rounded-md border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-blue-700" />
            Media Upload Magic-Byte Guard (Audio / Image)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
              Inspect Local File
              <input type="file" onChange={(e) => void handleFileCheck(e)} className="sr-only" />
            </label>
            <button
              type="button"
              onClick={handleSpoofTest}
              className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              Test Disguised Script Upload
            </button>
          </div>
        </div>
        {mediaCheck && (
          <p className={`text-xs font-medium ${mediaCheck.valid ? 'text-emerald-700' : 'text-red-700'}`}>
            {mediaCheck.reason}
          </p>
        )}
        <p className="text-[11px] text-slate-500">
          Out of scope: {OUT_OF_SCOPE_QUESTION_TYPES.map((o) => `${o.typeKey} — ${o.reason}`).join(' ')}
        </p>
      </section>

      {previewItem && (
        <StudentPreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}
    </div>
  );
}
