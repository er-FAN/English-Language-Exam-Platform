import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { SEED_ITEM_SAMPLES, SEED_STUDENT_HISTORY } from '../../data/phase6Seed';
import {
  analyzeItemPsychometrics,
  computeClassStats,
  computeSkillAverages,
  exportItemAnalyticsCsv,
  projectStudentVisibleHistory,
  type ItemHealthFlag,
} from '../../domain/analytics';
import type { SkillCategory } from '../../domain/questionTypes';
import { formatDisplayDate, type ClassRecord, type StudentRecord } from '../../domain/studentsClasses';

type AnalyticsTab = 'overview' | 'items' | 'history';

interface AnalyticsViewProps {
  readonly students: readonly StudentRecord[];
  readonly classes: readonly ClassRecord[];
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
}

const FLAG_LABELS: Readonly<Record<ItemHealthFlag, string>> = {
  healthy: 'Healthy',
  too_easy: 'Too easy',
  too_hard: 'Too hard',
  poor_discrimination: 'Low discrimination',
  negative_discrimination: 'Negative discrimination',
};

const FLAG_TONE: Readonly<Record<ItemHealthFlag, string>> = {
  healthy: 'text-emerald-700',
  too_easy: 'text-amber-700',
  too_hard: 'text-amber-700',
  poor_discrimination: 'text-amber-700',
  negative_discrimination: 'text-rose-700 font-semibold',
};

const SKILLS: readonly SkillCategory[] = ['grammar', 'vocabulary', 'reading', 'listening', 'writing'];

export function AnalyticsView({ students, classes, calendar, locale }: AnalyticsViewProps) {
  const isRtl = locale === 'fa';
  const [tab, setTab] = useState<AnalyticsTab>('overview');
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);

  const historyStudentOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const entry of SEED_STUDENT_HISTORY) {
      if (!byId.has(entry.studentId)) {
        const match = students.find((s) => s.id === entry.studentId);
        byId.set(entry.studentId, match?.fullName ?? entry.studentName);
      }
    }
    return Array.from(byId.entries()).map(([id, name]) => ({ id, name }));
  }, [students]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    historyStudentOptions[0]?.id ?? 'st-101',
  );

  const [exportNotice, setExportNotice] = useState('');

  const itemRows = useMemo(
    () => SEED_ITEM_SAMPLES.map((sample) => analyzeItemPsychometrics(sample)),
    [],
  );

  const visibleItemRows = useMemo(
    () => (needsReviewOnly ? itemRows.filter((r) => r.flag !== 'healthy') : itemRows),
    [itemRows, needsReviewOnly],
  );

  const flaggedItemsCount = useMemo(
    () => itemRows.filter((r) => r.flag !== 'healthy').length,
    [itemRows],
  );

  const gradedHistory = useMemo(
    () => SEED_STUDENT_HISTORY.filter((e) => !e.pendingManualReview && e.resultsPolicy !== 'never'),
    [],
  );

  const overallScoresPct = useMemo(
    () => gradedHistory.map((e) => (e.maxScore > 0 ? Number(((e.rawScore / e.maxScore) * 100).toFixed(1)) : 0)),
    [gradedHistory],
  );

  const overallStats = useMemo(() => computeClassStats(overallScoresPct, 60), [overallScoresPct]);
  const skillAverages = useMemo(() => computeSkillAverages(gradedHistory), [gradedHistory]);

  const classCohorts = useMemo(() => {
    const classIds = Array.from(new Set(SEED_STUDENT_HISTORY.map((e) => e.classId)));
    return classIds.map((classId) => {
      const cls = classes.find((c) => c.id === classId);
      const entries = gradedHistory.filter((e) => e.classId === classId);
      const pcts = entries.map((e) => (e.maxScore > 0 ? Number(((e.rawScore / e.maxScore) * 100).toFixed(1)) : 0));
      const stats = computeClassStats(pcts, 60);
      return {
        classId,
        name: cls?.name ?? classId,
        cefrLevel: cls?.cefrTarget ?? '—',
        totalRecorded: SEED_STUDENT_HISTORY.filter((e) => e.classId === classId).length,
        stats,
      };
    });
  }, [classes, gradedHistory]);

  const visibleHistory = useMemo(
    () => projectStudentVisibleHistory(SEED_STUDENT_HISTORY, selectedStudentId),
    [selectedStudentId],
  );

  const releasedChartPoints = useMemo(() => {
    const released = visibleHistory.filter((h) => h.visibility === 'released' && h.scorePct !== null);
    return released.map((h, idx) => ({
      id: h.attemptId,
      label: formatDisplayDate(h.takenAtIso, calendar, locale),
      title: h.examTitle,
      pct: h.scorePct as number,
      idx,
    }));
  }, [visibleHistory, calendar, locale]);

  const selectedStudentName =
    historyStudentOptions.find((s) => s.id === selectedStudentId)?.name ?? selectedStudentId;

  const handleExportCsv = () => {
    const csv = exportItemAnalyticsCsv(itemRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'item-analytics-ctt.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNotice(
      isRtl
        ? 'فایل CSV تحلیل سوالات (امن در برابر تزریق فرمول) صادر شد.'
        : 'Exported formula-safe CTT item analytics CSV.',
    );
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-blue-700">
            Phase 6 · Classical Test Theory &amp; Student History
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            {isRtl ? 'تحلیل آزمون و سوابق دانش‌آموز' : 'Analytics & Student History'}
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">
            {isRtl
              ? 'آمار کلاس، تحلیل دشواری (p) و تمایز (D) سوالات، و نمایش سوابق با رعایت دقیق سیاست انتشار نتایج.'
              : 'Cohort statistics, item difficulty (p) and discrimination (D), and results-policy-aware student attempt history.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isRtl ? 'خروجی CSV تحلیل' : 'Export Analytics CSV'}</span>
        </button>
      </section>

      {exportNotice && (
        <div className="border-b border-emerald-200 bg-emerald-50/60 px-4 py-2 text-xs text-emerald-800">
          {exportNotice}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Analytics sections"
        className="flex flex-nowrap overflow-x-auto gap-1 border-b border-slate-200"
      >
        {(
          [
            { id: 'overview', en: 'Class & Skill Overview', fa: 'خلاصه کلاس و مهارت‌ها' },
            { id: 'items', en: 'Item Analysis', fa: 'تحلیل سوالات' },
            { id: 'history', en: 'Student History', fa: 'سوابق دانش‌آموز' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition-colors ${
                active
                  ? 'border-blue-700 font-semibold text-blue-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {isRtl ? item.fa : item.en}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="space-y-8">
          <section className="grid grid-cols-2 gap-6 border-b border-slate-200 pb-6 lg:grid-cols-4">
            <div className="space-y-1">
              <p className="text-xs text-slate-500">{isRtl ? 'میانگین' : 'Mean Score'}</p>
              <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
                {overallStats.mean}%
              </p>
              <p className="text-xs text-slate-500">
                {overallStats.count} {isRtl ? 'آزمون تصحیح‌شده' : 'graded attempts'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">{isRtl ? 'میانه' : 'Median'}</p>
              <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
                {overallStats.median}%
              </p>
              <p dir="ltr" className={`text-xs text-slate-500 tabular-nums ${isRtl ? 'text-end' : ''}`}>
                SD {overallStats.stdDev}% · {overallStats.min}–{overallStats.max}%
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">{isRtl ? 'نرخ قبولی' : 'Pass Rate'}</p>
              <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
                {overallStats.passRatePct}%
              </p>
              <p className="text-xs text-slate-500">{isRtl ? 'حد نصاب ۶۰٪' : 'Threshold: 60%'}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-500">{isRtl ? 'سوالات نیازمند بازبینی' : 'Flagged Items'}</p>
              <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-amber-700 ${isRtl ? 'text-end' : ''}`}>
                {flaggedItemsCount} / {itemRows.length}
              </p>
              <p className="text-xs text-slate-500">
                {isRtl ? 'بر اساس شاخص p و D' : 'By CTT p / D bounds'}
              </p>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isRtl ? 'تسلط به تفکیک مهارت' : 'Skill Mastery Breakdown'}
              </h2>
              <p className="text-xs text-slate-500">
                {isRtl
                  ? 'میانگین درصد کسب‌شده روی آزمون‌های نهایی‌شده (بدون احتساب موارد در انتظار یا پنهان).'
                  : 'Mean percentage across released attempts only (excludes withheld or pending manual grading).'}
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
              {SKILLS.map((skill) => {
                const pct = skillAverages[skill];
                return (
                  <div key={skill} className="grid grid-cols-12 items-center gap-3 px-4 py-3">
                    <span className="col-span-4 sm:col-span-3 text-sm font-medium capitalize text-slate-800">
                      {skill}
                    </span>
                    <div className="col-span-6 sm:col-span-7 h-2 rounded-sm bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-700"
                        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                      />
                    </div>
                    <span
                      dir="ltr"
                      className="col-span-2 text-end font-mono text-xs font-medium tabular-nums text-slate-700"
                    >
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              {isRtl ? 'مقایسه کلاس‌ها' : 'Class Cohort Comparison'}
            </h2>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-start">{isRtl ? 'کلاس' : 'Class'}</th>
                    <th className="px-4 py-2.5 text-start">CEFR</th>
                    <th className="px-4 py-2.5 text-end">{isRtl ? 'تعداد' : 'Graded / Total'}</th>
                    <th className="px-4 py-2.5 text-end">{isRtl ? 'میانگین' : 'Mean'}</th>
                    <th className="px-4 py-2.5 text-end">{isRtl ? 'میانه' : 'Median'}</th>
                    <th className="px-4 py-2.5 text-end">{isRtl ? 'نرخ قبولی' : 'Pass Rate'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {classCohorts.map((row) => (
                    <tr key={row.classId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.cefrLevel}</td>
                      <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-700">
                        {row.stats.count} / {row.totalRecorded}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-900">
                        {row.stats.mean}%
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-700">
                        {row.stats.median}%
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-900">
                        {row.stats.passRatePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">
              {isRtl
                ? 'توجه: نمایشگر پیش‌نمایش از داده‌های نمونه محلی برای نمایش شاخص‌های کلاس و سوالات استفاده می‌کند.'
                : 'Note: Preview uses deterministic sample attempt records. Production queries v_item_analytics and v_student_attempt_history under RLS.'}
            </p>
          </section>
        </div>
      )}

      {tab === 'items' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              {isRtl
                ? 'مقادیر شاخص دشواری (p) و تمایز بالا/پایین ۲۷٪ (D). سوالات با D منفی باید فوری بررسی شوند.'
                : 'Classical Test Theory difficulty (p) and Upper/Lower 27% discrimination (D). Negative D flags potential key or stem errors.'}
            </p>
            <button
              type="button"
              onClick={() => setNeedsReviewOnly((v) => !v)}
              aria-pressed={needsReviewOnly}
              className={`whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                needsReviewOnly
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {needsReviewOnly
                ? isRtl
                  ? 'نمایش فقط نیازمند بازبینی (فعال)'
                  : 'Needs Review Only (Active)'
                : isRtl
                  ? 'فیلتر نیازمند بازبینی'
                  : 'Needs Review Only'}
            </button>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start">Question ID</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'مهارت / سطح' : 'Skill / CEFR'}</th>
                  <th className="px-4 py-2.5 text-end">{isRtl ? 'پاسخ‌ها' : 'Attempts'}</th>
                  <th className="px-4 py-2.5 text-end">Difficulty (p)</th>
                  <th className="px-4 py-2.5 text-end">Discrimination (D)</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'وضعیت' : 'Health Flag'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'توصیه' : 'Recommendation'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleItemRows.map((row) => (
                  <tr key={row.questionId} className="hover:bg-slate-50/70">
                    <td dir="ltr" className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {row.questionId}
                    </td>
                    <td dir="ltr" className="px-4 py-3 text-xs text-slate-700 capitalize">
                      {row.skill} · {row.cefr}
                    </td>
                    <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-700">
                      {row.attemptsCount}
                    </td>
                    <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-900">
                      {row.difficultyP.toFixed(2)}
                    </td>
                    <td
                      dir="ltr"
                      className={`px-4 py-3 text-end font-mono text-xs tabular-nums ${
                        row.discriminationD < 0 ? 'font-semibold text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      {row.discriminationD.toFixed(2)}
                    </td>
                    <td className={`px-4 py-3 text-xs ${FLAG_TONE[row.flag]}`}>
                      {FLAG_LABELS[row.flag]}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.recommendation}</td>
                  </tr>
                ))}
                {visibleItemRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                      No flagged items match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                {isRtl ? 'نمای سوابق قابل‌مشاهده برای دانش‌آموز' : 'Student-Visible History Projection'}
              </h2>
              <p className="text-xs text-slate-600">
                {isRtl
                  ? 'آزمون‌های دارای سیاست never یا در انتظار تصحیح دستی، نمره را لو نمی‌دهند.'
                  : 'Projected via v_student_attempt_history rules: never-release and pending after_grading scores remain hidden.'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <span>{isRtl ? 'دانش‌آموز:' : 'Student:'}</span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {historyStudentOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <section className="rounded-md border border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {selectedStudentName} — {isRtl ? 'روند پیشرفت نمرات منتشرشده' : 'Released Score Progression'}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {releasedChartPoints.length} {isRtl ? 'نمره منتشرشده' : 'released'}
              </span>
            </div>

            {releasedChartPoints.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isRtl
                  ? 'هیچ نمره منتشرشده‌ای برای رسم نمودار در دسترس نیست (سیاست انتشار یا انتظار تصحیح).'
                  : 'No released scores available to chart due to exam results_policy.'}
              </p>
            ) : (
              <div dir="ltr" className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 640 190"
                  role="img"
                  aria-label={`Score progression chart for ${selectedStudentName}`}
                  className="h-48 w-full min-w-[420px]"
                >
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = 150 - (tick / 100) * 120;
                    return (
                      <g key={tick}>
                        <line x1={48} x2={608} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
                        <text x={38} y={y + 4} textAnchor="end" fontSize={10} fill="#64748b">
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {releasedChartPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth={2}
                      points={releasedChartPoints
                        .map((pt, idx) => {
                          const x =
                            48 + (idx / Math.max(1, releasedChartPoints.length - 1)) * 560;
                          const y = 150 - (pt.pct / 100) * 120;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                  )}

                  {releasedChartPoints.map((pt, idx) => {
                    const x =
                      releasedChartPoints.length === 1
                        ? 328
                        : 48 + (idx / Math.max(1, releasedChartPoints.length - 1)) * 560;
                    const y = 150 - (pt.pct / 100) * 120;
                    return (
                      <g key={pt.id}>
                        <circle cx={x} cy={y} r={4.5} fill="#1d4ed8" />
                        <text x={x} y={y - 10} textAnchor="middle" fontSize={11} fontWeight={600} fill="#0f172a">
                          {pt.pct}%
                        </text>
                        <text x={x} y={172} textAnchor="middle" fontSize={10} fill="#64748b">
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'آزمون' : 'Exam'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'تاریخ' : 'Date'}</th>
                  <th className="px-4 py-2.5 text-start">{isRtl ? 'وضعیت نمایش' : 'Visibility'}</th>
                  <th className="px-4 py-2.5 text-end">{isRtl ? 'نتیجه' : 'Score'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleHistory.map((row) => (
                  <tr key={row.attemptId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{row.examTitle}</td>
                    <td dir="ltr" className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                      {formatDisplayDate(row.takenAtIso, calendar, locale)}
                    </td>
                    <td
                      className={`px-4 py-3 text-xs ${
                        row.visibility === 'released'
                          ? 'text-emerald-700'
                          : row.visibility === 'pending_grading'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {row.visibility === 'released'
                        ? 'Released'
                        : row.visibility === 'pending_grading'
                          ? 'Pending grading'
                          : 'Withheld'}
                    </td>
                    <td
                      dir="ltr"
                      className={`px-4 py-3 text-end font-mono text-xs tabular-nums ${
                        row.visibility === 'released' ? 'font-semibold text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {row.scoreLabel}
                    </td>
                  </tr>
                ))}
                {visibleHistory.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                      No attempt history records for this student.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
