import { useMemo, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import {
  formatBlueprintRule,
  generateExamVariants,
  resolveStudentExamPolicy,
  validateExamDefinition,
  type BlueprintRule,
  type ExamAssignment,
  type ExamDefinition,
  type NavigationPolicy,
  type QuestionExposure,
  type QuestionSkill,
  type QuestionTypeKey,
  type ResultsPolicy,
} from '../../domain/examBuilder';
import type { PersonalExamLinkRecord } from '../../domain/personalLinks';
import type { QuestionBankItem } from '../../domain/questionTypes';
import { formatDisplayDate, type ClassRecord, type StudentRecord } from '../../domain/studentsClasses';
import { PersonalLinksPanel } from './PersonalLinksPanel';

type DetailTab = 'blueprint' | 'policies' | 'assignments' | 'links';

interface ExamBuilderViewProps {
  readonly exams: readonly ExamDefinition[];
  readonly questions: readonly QuestionBankItem[];
  readonly classes: readonly ClassRecord[];
  readonly students: readonly StudentRecord[];
  readonly assignments: readonly ExamAssignment[];
  readonly exposures: readonly QuestionExposure[];
  readonly personalLinks: readonly PersonalExamLinkRecord[];
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
  readonly canManage: boolean;
  readonly onUpdateExams: (
    next: ExamDefinition[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
  readonly onUpdateAssignments: (
    next: ExamAssignment[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
  readonly onUpdateLinks: (
    next: PersonalExamLinkRecord[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
}

export function ExamBuilderView({
  exams,
  questions,
  classes,
  students,
  assignments,
  exposures,
  personalLinks,
  calendar,
  locale,
  canManage,
  onUpdateExams,
  onUpdateAssignments,
  onUpdateLinks,
}: ExamBuilderViewProps) {
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? '');
  const [activeTab, setActiveTab] = useState<DetailTab>('blueprint');
  const [showCreate, setShowCreate] = useState(false);

  // Create exam form state
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState(45);
  const [newNav, setNewNav] = useState<NavigationPolicy>('free');
  const [newResults, setNewResults] = useState<ResultsPolicy>('after_grading');
  const [createError, setCreateError] = useState('');

  // Add blueprint rule state
  const [ruleSkill, setRuleSkill] = useState<QuestionSkill>('grammar');
  const [ruleCefr, setRuleCefr] = useState<'A2' | 'B1' | 'B2' | 'C1' | 'any'>('B2');
  const [ruleType, setRuleType] = useState<QuestionTypeKey | 'any'>('any');
  const [ruleCount, setRuleCount] = useState(1);
  const [rulePoints, setRulePoints] = useState(2);

  // Assignment form state
  const [asgTargetType, setAsgTargetType] = useState<'class' | 'student'>('class');
  const [asgTargetId, setAsgTargetId] = useState(classes[0]?.id ?? '');
  const [asgExtraTime, setAsgExtraTime] = useState(0);
  const [asgExtraAttempts, setAsgExtraAttempts] = useState(0);
  const [asgNotes, setAsgNotes] = useState('');

  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? exams[0];

  const variantBundle = useMemo(() => {
    if (!selectedExam) return null;
    return generateExamVariants(selectedExam, questions, exposures);
  }, [selectedExam, questions, exposures]);

  const examValidationErrors = useMemo(
    () => (selectedExam ? validateExamDefinition(selectedExam) : []),
    [selectedExam],
  );

  if (!selectedExam) {
    return (
      <div className="rounded-md border border-slate-200 p-8 text-center text-sm text-slate-600">
        No exams created yet.
      </div>
    );
  }

  const updateSelectedExam = (patch: Partial<ExamDefinition>, action: string, summary: string) => {
    const next = exams.map((e) =>
      e.id === selectedExam.id ? { ...e, ...patch, updatedAtIso: new Date().toISOString() } : e,
    );
    onUpdateExams(next, action, selectedExam.id, summary);
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (newTitle.trim().length < 3) {
      setCreateError('Enter an exam title of at least 3 characters.');
      return;
    }
    const id = `exam-${Date.now().toString(36)}`;
    const now = Date.now();
    const created: ExamDefinition = {
      id,
      title: newTitle.trim(),
      description: 'Draft exam created in Exam Builder.',
      status: 'draft',
      startsAtIso: new Date(now + 86_400_000).toISOString(),
      endsAtIso: new Date(now + 4 * 86_400_000).toISOString(),
      durationMinutes: newDuration,
      attemptsAllowed: 1,
      shuffleQuestions: true,
      shuffleOptions: true,
      navigationPolicy: newNav,
      resultsPolicy: newResults,
      integrityPolicy: {
        flagTabSwitches: true,
        flagPasteBurst: true,
        flagWindowBlur: true,
        allowCopyPaste: false,
        riskReviewThreshold: 30,
      },
      cooldownDays: 30,
      cooldownExams: 2,
      cooldownFallback: 'warn_admin',
      adjacencyRules: {
        noConsecutiveSkill: true,
        noConsecutiveSubSkill: true,
        noConsecutiveType: true,
        noConsecutivePassage: true,
      },
      variantBaseSeed: Math.floor(now % 1000000),
      sections: [
        {
          id: `sec-${Date.now().toString(36)}`,
          title: 'Section 1',
          instructions: 'Complete all items.',
          timeLimitMinutes: newDuration,
          rules: [
            { id: `br-${Date.now().toString(36)}`, skill: 'grammar', cefr: 'B2', typeKey: 'any', count: 1, pointsPerItem: 2 },
          ],
        },
      ],
      updatedAtIso: new Date(now).toISOString(),
    };
    onUpdateExams([created, ...exams], 'exam.created', id, `Created draft exam "${created.title}".`);
    setSelectedExamId(id);
    setNewTitle('');
    setShowCreate(false);
    setActiveTab('blueprint');
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const firstSection = selectedExam.sections[0];
    if (!firstSection) return;
    const rule: BlueprintRule = {
      id: `br-${Date.now().toString(36)}`,
      skill: ruleSkill,
      cefr: ruleCefr,
      typeKey: ruleType,
      count: ruleCount,
      pointsPerItem: rulePoints,
    };
    const nextSections = selectedExam.sections.map((s, idx) =>
      idx === 0 ? { ...s, rules: [...s.rules, rule] } : s,
    );
    updateSelectedExam(
      { sections: nextSections },
      'exam.blueprint_updated',
      `Added blueprint rule (${formatBlueprintRule(rule)}) to ${selectedExam.title}.`,
    );
  };

  const handleRemoveRule = (sectionId: string, ruleId: string) => {
    const nextSections = selectedExam.sections.map((s) =>
      s.id === sectionId ? { ...s, rules: s.rules.filter((r) => r.id !== ruleId) } : s,
    );
    updateSelectedExam(
      { sections: nextSections },
      'exam.blueprint_updated',
      `Removed blueprint rule ${ruleId} from ${selectedExam.title}.`,
    );
  };

  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      asgTargetType === 'class'
        ? classes.find((c) => c.id === asgTargetId)?.name
        : students.find((s) => s.id === asgTargetId)?.fullName;
    if (!label) return;
    const nextItem: ExamAssignment = {
      id: `asg-${Date.now().toString(36)}`,
      examId: selectedExam.id,
      targetType: asgTargetType,
      targetId: asgTargetId,
      targetLabel: label,
      extraTimeMinutes: asgExtraTime,
      extraAttempts: asgExtraAttempts,
      accommodations: asgNotes.trim(),
      createdAtIso: new Date().toISOString(),
    };
    onUpdateAssignments(
      [nextItem, ...assignments],
      'exam.assigned',
      nextItem.id,
      `Assigned ${selectedExam.title} to ${asgTargetType} "${label}" (+${asgExtraTime}m, +${asgExtraAttempts} attempts).`,
    );
    setAsgExtraTime(0);
    setAsgExtraAttempts(0);
    setAsgNotes('');
  };

  const examAssignments = assignments.filter((a) => a.examId === selectedExam.id);

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-700">
            Phase 3 · Exam Builder, Blueprints, Repetition Control &amp; Personal Links
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {locale === 'fa' ? 'آزمون‌ساز، بلوپرینت و لینک‌های شخصی' : 'Exams, Blueprints & Personal Links'}
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Configure scheduling windows, blueprint rules, cross-exam cooldowns, equivalent A/B/C
            variants, cohort assignments, and SHA-256-hashed personal exam links.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Exam
        </button>
      </section>

      {showCreate && (
        <form
          onSubmit={handleCreateExam}
          className="grid gap-4 rounded-md border border-slate-200 bg-slate-50/70 p-5 sm:grid-cols-12"
        >
          <label className="space-y-1 text-xs sm:col-span-5">
            <span className="font-medium text-slate-700">Exam title</span>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Spring B2 Reading & Listening"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="font-medium text-slate-700">Duration (min)</span>
            <input
              type="number"
              min={5}
              max={360}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value) || 45)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="font-medium text-slate-700">Navigation</span>
            <select
              value={newNav}
              onChange={(e) => setNewNav(e.target.value as NavigationPolicy)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="free">Free</option>
              <option value="forward_only">Forward-only</option>
            </select>
          </label>
          <label className="space-y-1 text-xs sm:col-span-3">
            <span className="font-medium text-slate-700">Results release</span>
            <select
              value={newResults}
              onChange={(e) => setNewResults(e.target.value as ResultsPolicy)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="after_grading">After grading</option>
              <option value="immediate">Immediate</option>
              <option value="never">Never</option>
            </select>
          </label>
          {createError && (
            <p className="text-xs font-medium text-red-700 sm:col-span-12" role="alert">
              {createError}
            </p>
          )}
          <div className="flex items-center gap-2 sm:col-span-12">
            <button
              type="submit"
              className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Create Draft Exam
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {exams.map((exam) => {
          const active = exam.id === selectedExam.id;
          return (
            <button
              key={exam.id}
              type="button"
              onClick={() => setSelectedExamId(exam.id)}
              className={`rounded-md border p-4 text-start transition-colors space-y-1 ${
                active
                  ? 'border-blue-600 bg-blue-50/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 truncate">{exam.title}</span>
                <span className="shrink-0 text-xs font-medium text-slate-600">{exam.status}</span>
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                {exam.durationMinutes} min
                <span className="mx-1.5" aria-hidden="true">·</span>
                {exam.navigationPolicy === 'free' ? 'Free nav' : 'Forward-only'}
                <span className="mx-1.5" aria-hidden="true">·</span>
                Cooldown {exam.cooldownDays}d / {exam.cooldownExams} exams
              </p>
            </button>
          );
        })}
      </div>

      {examValidationErrors.length > 0 && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 space-y-1">
          {examValidationErrors.map((err) => (
            <p key={err}>{err}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {([
            ['blueprint', 'Blueprint & Variants'],
            ['policies', 'Policies & Cooldown'],
            ['assignments', 'Assignments & Overrides'],
            ['links', 'Personal Links'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'blueprint' && (
          <button
            type="button"
            disabled={!canManage}
            onClick={() =>
              updateSelectedExam(
                { variantBaseSeed: selectedExam.variantBaseSeed + 79 },
                'exam.variants_regenerated',
                `Regenerated A/B/C variants with new deterministic seed for ${selectedExam.title}.`,
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reseed Variants (A/B/C)
          </button>
        )}
      </div>

      {activeTab === 'blueprint' && variantBundle && (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Sections &amp; Blueprint Rules</h2>
            <div className="space-y-4">
              {selectedExam.sections.map((section) => (
                <div key={section.id} className="rounded-md border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{section.title}</p>
                      <p className="text-xs text-slate-500">{section.instructions}</p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-600">
                      {section.timeLimitMinutes ?? selectedExam.durationMinutes} min limit
                    </span>
                  </div>
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {section.rules.map((rule) => (
                      <li key={rule.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <span className="text-slate-800">{formatBlueprintRule(rule)}</span>
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() => handleRemoveRule(section.id, rule.id)}
                          className="text-slate-500 hover:text-red-700 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddRule}
              className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-12 items-end"
            >
              <label className="space-y-1 text-xs sm:col-span-3">
                <span className="font-medium text-slate-700">Skill</span>
                <select
                  value={ruleSkill}
                  onChange={(e) => setRuleSkill(e.target.value as QuestionSkill)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {(['grammar', 'vocabulary', 'reading', 'listening', 'writing'] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="font-medium text-slate-700">CEFR</span>
                <select
                  value={ruleCefr}
                  onChange={(e) => setRuleCefr(e.target.value as 'A2' | 'B1' | 'B2' | 'C1' | 'any')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {(['any', 'A2', 'B1', 'B2', 'C1'] as const).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-3">
                <span className="font-medium text-slate-700">Type</span>
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as QuestionTypeKey | 'any')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="any">Any type</option>
                  <option value="mcq_single">mcq_single</option>
                  <option value="fill_blank">fill_blank</option>
                  <option value="tfng">tfng</option>
                  <option value="reading_group">reading_group</option>
                  <option value="listening_group">listening_group</option>
                  <option value="writing_essay">writing_essay</option>
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-1">
                <span className="font-medium text-slate-700">Count</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={ruleCount}
                  onChange={(e) => setRuleCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1 text-xs sm:col-span-1">
                <span className="font-medium text-slate-700">Pts</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={rulePoints}
                  onChange={(e) => setRulePoints(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={!canManage}
                className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 sm:col-span-2"
              >
                Add Rule
              </button>
            </form>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Generated Equivalent Variants (A / B / C)</h2>
              <p className="text-xs text-slate-600 tabular-nums" dir="ltr">
                Mean difficulty spread: <strong>{variantBundle.difficultySpread}</strong> ·{' '}
                {variantBundle.balanced ? 'Balanced' : 'Review balance'} · Base seed {selectedExam.variantBaseSeed}
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              {variantBundle.variants.map((variant) => (
                <div key={variant.label} className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">Variant {variant.label}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-600" dir="ltr">
                      {variant.totalPoints} pts · p={variant.meanDifficulty}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-700" dir="ltr">
                    {variant.questionIds.join(' → ') || 'No items matched'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {variant.satisfiable ? 'All adjacency & blueprint constraints satisfied.' : 'Constraint warning present.'}
                  </p>
                  {variant.excludedByCooldown.length > 0 && (
                    <p className="text-xs text-slate-600" dir="ltr">
                      Cooldown excluded: {variant.excludedByCooldown.join(', ')}
                    </p>
                  )}
                  {variant.warnings.length > 0 && (
                    <ul className="space-y-1 border-t border-slate-100 pt-2 text-xs text-amber-800">
                      {variant.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'policies' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-md border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Scheduling &amp; Delivery Policies</h2>
            <p className="text-xs text-slate-600 tabular-nums">
              Window: {formatDisplayDate(selectedExam.startsAtIso, calendar, locale)} to{' '}
              {formatDisplayDate(selectedExam.endsAtIso, calendar, locale)}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Status</span>
                <select
                  value={selectedExam.status}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateSelectedExam(
                      { status: e.target.value as ExamDefinition['status'] },
                      'exam.status_changed',
                      `Changed exam "${selectedExam.title}" status to ${e.target.value}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="draft">draft</option>
                  <option value="scheduled">scheduled</option>
                  <option value="published">published</option>
                  <option value="closed">closed</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Navigation</span>
                <select
                  value={selectedExam.navigationPolicy}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateSelectedExam(
                      { navigationPolicy: e.target.value as NavigationPolicy },
                      'exam.policy_updated',
                      `Set navigation policy to ${e.target.value} on ${selectedExam.title}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="free">Free navigation</option>
                  <option value="forward_only">Forward-only</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Results release</span>
                <select
                  value={selectedExam.resultsPolicy}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateSelectedExam(
                      { resultsPolicy: e.target.value as ResultsPolicy },
                      'exam.policy_updated',
                      `Set results release policy to ${e.target.value} on ${selectedExam.title}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="immediate">Immediate</option>
                  <option value="after_grading">After manual grading</option>
                  <option value="never">Never (admin only)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Allowed attempts</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  disabled={!canManage}
                  value={selectedExam.attemptsAllowed}
                  onChange={(e) =>
                    updateSelectedExam(
                      { attemptsAllowed: Math.min(5, Math.max(1, Number(e.target.value) || 1)) },
                      'exam.policy_updated',
                      `Updated allowed attempts on ${selectedExam.title}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono tabular-nums"
                />
              </label>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Repetition Control &amp; Integrity</h2>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Cooldown days</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  disabled={!canManage}
                  value={selectedExam.cooldownDays}
                  onChange={(e) =>
                    updateSelectedExam(
                      { cooldownDays: Math.max(0, Number(e.target.value) || 0) },
                      'exam.cooldown_updated',
                      `Set cooldown days to ${e.target.value} on ${selectedExam.title}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Exhaustion fallback</span>
                <select
                  value={selectedExam.cooldownFallback}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateSelectedExam(
                      { cooldownFallback: e.target.value as ExamDefinition['cooldownFallback'] },
                      'exam.cooldown_updated',
                      `Set cooldown fallback to ${e.target.value} on ${selectedExam.title}.`,
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="warn_admin">warn_admin</option>
                  <option value="oldest_seen_first">oldest_seen_first</option>
                  <option value="relax_rule">relax_rule</option>
                </select>
              </label>
            </div>
            <p className="border-t border-slate-100 pt-3 text-xs text-slate-600">
              Integrity defaults: zero camera, microphone, or screen-recording permissions. Review
              queue threshold: <strong className="font-mono tabular-nums">{selectedExam.integrityPolicy.riskReviewThreshold}</strong> (human decision required).
            </p>
          </div>
        </div>
      )}

      {activeTab === 'assignments' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddAssignment}
            className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-12 items-end"
          >
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-slate-700">Assign to</span>
              <select
                value={asgTargetType}
                onChange={(e) => {
                  const t = e.target.value as 'class' | 'student';
                  setAsgTargetType(t);
                  setAsgTargetId(t === 'class' ? (classes[0]?.id ?? '') : (students[0]?.id ?? ''));
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="class">Class</option>
                <option value="student">Student override</option>
              </select>
            </label>
            <label className="space-y-1 text-xs sm:col-span-3">
              <span className="font-medium text-slate-700">Target</span>
              <select
                value={asgTargetId}
                onChange={(e) => setAsgTargetId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                {(asgTargetType === 'class' ? classes : students).map((row) => (
                  <option key={row.id} value={row.id}>
                    {'name' in row ? row.name : row.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-slate-700">Extra min</span>
              <input
                type="number"
                min={0}
                max={180}
                value={asgExtraTime}
                onChange={(e) => setAsgExtraTime(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs sm:col-span-1">
              <span className="font-medium text-slate-700">+Tries</span>
              <input
                type="number"
                min={0}
                max={3}
                value={asgExtraAttempts}
                onChange={(e) => setAsgExtraAttempts(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-slate-700">Accommodation</span>
              <input
                type="text"
                value={asgNotes}
                onChange={(e) => setAsgNotes(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
              />
            </label>
            <button
              type="submit"
              disabled={!canManage}
              className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 sm:col-span-2"
            >
              Add Assignment
            </button>
          </form>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full min-w-[640px] border-collapse text-start text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">Scope</th>
                  <th className="px-4 py-2.5 text-start font-medium">Target</th>
                  <th className="px-4 py-2.5 text-end font-medium">Extra Time</th>
                  <th className="px-4 py-2.5 text-end font-medium">Extra Attempts</th>
                  <th className="px-4 py-2.5 text-start font-medium">Accommodations</th>
                  <th className="px-4 py-2.5 text-start font-medium">Effective Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {examAssignments.map((asg) => {
                  const effective =
                    asg.targetType === 'student'
                      ? resolveStudentExamPolicy(
                          selectedExam,
                          examAssignments,
                          asg.targetId,
                          students.find((s) => s.id === asg.targetId)?.classIds ?? [],
                        )
                      : null;
                  return (
                    <tr key={asg.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600">{asg.targetType}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{asg.targetLabel}</td>
                      <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-700" dir="ltr">
                        +{asg.extraTimeMinutes}m
                      </td>
                      <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-700" dir="ltr">
                        +{asg.extraAttempts}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{asg.accommodations || '—'}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700" dir="ltr">
                        {effective
                          ? `${effective.totalDurationMinutes}m / ${effective.maxAttempts} tries`
                          : `${selectedExam.durationMinutes + asg.extraTimeMinutes}m / ${selectedExam.attemptsAllowed + asg.extraAttempts} tries`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'links' && (
        <PersonalLinksPanel
          exam={selectedExam}
          students={students}
          links={personalLinks}
          calendar={calendar}
          locale={locale}
          canManage={canManage}
          onUpdateLinks={onUpdateLinks}
        />
      )}
    </div>
  );
}
