/**
 * Pure Classical Test Theory (CTT) analytics, class summary statistics,
 * results-policy-aware student history projection, and formula-safe CSV export.
 */

import type { ResultsPolicy } from './examBuilder';
import type { SkillCategory } from './questionTypes';

export interface ItemResponseSample {
  readonly questionId: string;
  readonly skill: SkillCategory;
  readonly cefr: 'A2' | 'B1' | 'B2' | 'C1';
  readonly maxScore: number;
  /** Paired [itemScore, studentTotalPercent] across attempts for difficulty & discrimination. */
  readonly pairs: readonly { readonly score: number; readonly totalPct: number }[];
}

export type ItemHealthFlag =
  | 'healthy'
  | 'too_easy'
  | 'too_hard'
  | 'poor_discrimination'
  | 'negative_discrimination';

export interface ItemAnalyticsRow {
  readonly questionId: string;
  readonly skill: SkillCategory;
  readonly cefr: 'A2' | 'B1' | 'B2' | 'C1';
  readonly attemptsCount: number;
  readonly difficultyP: number;
  readonly discriminationD: number;
  readonly flag: ItemHealthFlag;
  readonly recommendation: string;
}

export interface ClassScoreStats {
  readonly count: number;
  readonly mean: number;
  readonly median: number;
  readonly min: number;
  readonly max: number;
  readonly stdDev: number;
  readonly passRatePct: number;
}

export interface StudentHistoryEntry {
  readonly attemptId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly classId: string;
  readonly examTitle: string;
  readonly takenAtIso: string;
  readonly resultsPolicy: ResultsPolicy;
  readonly pendingManualReview: boolean;
  readonly rawScore: number;
  readonly maxScore: number;
  readonly skillScoresPct: Readonly<Record<SkillCategory, number>>;
}

export interface VisibleHistoryEntry {
  readonly attemptId: string;
  readonly examTitle: string;
  readonly takenAtIso: string;
  readonly visibility: 'released' | 'pending_grading' | 'withheld';
  readonly scorePct: number | null;
  readonly scoreLabel: string;
}

/** Compute cohort score distribution statistics (0–100 percentages). */
export function computeClassStats(scoresPct: readonly number[], passThreshold = 60): ClassScoreStats {
  if (scoresPct.length === 0) {
    return { count: 0, mean: 0, median: 0, min: 0, max: 0, stdDev: 0, passRatePct: 0 };
  }
  const sorted = [...scoresPct].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const passCount = sorted.filter((v) => v >= passThreshold).length;

  return {
    count: n,
    mean: Number(mean.toFixed(1)),
    median: Number(median.toFixed(1)),
    min: Number(sorted[0].toFixed(1)),
    max: Number(sorted[n - 1].toFixed(1)),
    stdDev: Number(Math.sqrt(variance).toFixed(1)),
    passRatePct: Number(((passCount / n) * 100).toFixed(1)),
  };
}

/**
 * Compute Classical Test Theory difficulty (p-value) and Upper/Lower 27% discrimination (D-value).
 */
export function analyzeItemPsychometrics(sample: ItemResponseSample): ItemAnalyticsRow {
  const n = sample.pairs.length;
  if (n === 0 || sample.maxScore <= 0) {
    return {
      questionId: sample.questionId,
      skill: sample.skill,
      cefr: sample.cefr,
      attemptsCount: 0,
      difficultyP: 0,
      discriminationD: 0,
      flag: 'healthy',
      recommendation: 'Insufficient data.',
    };
  }

  const avgScore = sample.pairs.reduce((acc, p) => acc + p.score, 0) / n;
  const p = Number(Math.min(1, Math.max(0, avgScore / sample.maxScore)).toFixed(2));

  const sorted = [...sample.pairs].sort((a, b) => b.totalPct - a.totalPct);
  const groupSize = Math.max(1, Math.round(n * 0.27));
  const upper = sorted.slice(0, groupSize);
  const lower = sorted.slice(-groupSize);

  const pUpper = upper.reduce((acc, x) => acc + x.score / sample.maxScore, 0) / upper.length;
  const pLower = lower.reduce((acc, x) => acc + x.score / sample.maxScore, 0) / lower.length;
  const d = Number((pUpper - pLower).toFixed(2));

  let flag: ItemHealthFlag = 'healthy';
  let recommendation = 'Keep in active bank.';
  if (d < 0) {
    flag = 'negative_discrimination';
    recommendation = 'Urgent review: check answer key or ambiguous stem.';
  } else if (p < 0.2) {
    flag = 'too_hard';
    recommendation = 'Too difficult; review wording or CEFR tag.';
  } else if (p > 0.9) {
    flag = 'too_easy';
    recommendation = 'Too easy; replace weak distractors.';
  } else if (d < 0.15) {
    flag = 'poor_discrimination';
    recommendation = 'Low separation between upper/lower scorers.';
  }

  return {
    questionId: sample.questionId,
    skill: sample.skill,
    cefr: sample.cefr,
    attemptsCount: n,
    difficultyP: p,
    discriminationD: d,
    flag,
    recommendation,
  };
}

/** Project student attempt history respecting exam results_policy (never leak withheld grades). */
export function projectStudentVisibleHistory(
  entries: readonly StudentHistoryEntry[],
  studentId: string,
): VisibleHistoryEntry[] {
  return entries
    .filter((e) => e.studentId === studentId)
    .sort((a, b) => Date.parse(a.takenAtIso) - Date.parse(b.takenAtIso))
    .map((e) => {
      if (e.resultsPolicy === 'never') {
        return {
          attemptId: e.attemptId,
          examTitle: e.examTitle,
          takenAtIso: e.takenAtIso,
          visibility: 'withheld',
          scorePct: null,
          scoreLabel: 'Withheld by policy',
        };
      }
      if (e.resultsPolicy === 'after_grading' && e.pendingManualReview) {
        return {
          attemptId: e.attemptId,
          examTitle: e.examTitle,
          takenAtIso: e.takenAtIso,
          visibility: 'pending_grading',
          scorePct: null,
          scoreLabel: 'Pending manual grading',
        };
      }
      const pct = e.maxScore > 0 ? Number(((e.rawScore / e.maxScore) * 100).toFixed(1)) : 0;
      return {
        attemptId: e.attemptId,
        examTitle: e.examTitle,
        takenAtIso: e.takenAtIso,
        visibility: 'released',
        scorePct: pct,
        scoreLabel: `${e.rawScore} / ${e.maxScore} (${pct}%)`,
      };
    });
}

/** Compute mean mastery percentage per English skill across entries. */
export function computeSkillAverages(
  entries: readonly StudentHistoryEntry[],
): Readonly<Record<SkillCategory, number>> {
  const skills: readonly SkillCategory[] = ['grammar', 'vocabulary', 'reading', 'listening', 'writing'];
  const result = { grammar: 0, vocabulary: 0, reading: 0, listening: 0, writing: 0 };
  if (entries.length === 0) return result;
  for (const s of skills) {
    const sum = entries.reduce((acc, e) => acc + (e.skillScoresPct[s] ?? 0), 0);
    result[s] = Number((sum / entries.length).toFixed(1));
  }
  return result;
}

/** Formula-injection-safe CSV export for item psychometrics. */
export function exportItemAnalyticsCsv(rows: readonly ItemAnalyticsRow[]): string {
  const safeCell = (val: string | number): string => {
    const s = String(val);
    const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const header = ['Question ID', 'Skill', 'CEFR', 'Attempts', 'Difficulty (p)', 'Discrimination (D)', 'Flag', 'Recommendation'];
  const lines = rows.map((r) =>
    [r.questionId, r.skill, r.cefr, r.attemptsCount, r.difficultyP, r.discriminationD, r.flag, r.recommendation]
      .map(safeCell)
      .join(','),
  );
  return [header.map(safeCell).join(','), ...lines].join('\n');
}
