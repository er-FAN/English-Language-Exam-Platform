/**
 * Rubric-based Manual Grading Center domain logic.
 * Supports double-blind anonymity masking and inter-rater reliability alerts.
 */

export interface RubricCriterion {
  readonly id: string;
  readonly label: string;
  readonly maxPoints: number;
}

export const IELTS_WRITING_RUBRIC: readonly RubricCriterion[] = [
  { id: 'task_response', label: 'Task Response', maxPoints: 2.5 },
  { id: 'coherence', label: 'Coherence & Cohesion', maxPoints: 2.5 },
  { id: 'lexical', label: 'Lexical Resource', maxPoints: 2.5 },
  { id: 'grammar', label: 'Grammatical Range & Accuracy', maxPoints: 2.5 },
];

export interface GradingQueueItem {
  readonly id: string;
  readonly attemptId: string;
  readonly studentName: string;
  readonly blindAlias: string;
  readonly questionId: string;
  readonly promptStem: string;
  readonly responseText: string;
  readonly maxScore: number;
  readonly criterionScores: Readonly<Record<string, number>>;
  readonly feedback: string;
  readonly status: 'pending' | 'graded';
  readonly secondRaterScore: number | null;
}

export const INTER_RATER_DELTA_ALERT = 2.0;

/** Clamp and sum rubric criterion scores safely within [0, maxScore]. */
export function computeRubricTotal(
  criterionScores: Readonly<Record<string, number>>,
  rubric: readonly RubricCriterion[] = IELTS_WRITING_RUBRIC,
): { total: number; maxTotal: number } {
  let total = 0;
  let maxTotal = 0;
  for (const c of rubric) {
    maxTotal += c.maxPoints;
    const raw = criterionScores[c.id] ?? 0;
    const clamped = Math.min(c.maxPoints, Math.max(0, Number.isFinite(raw) ? raw : 0));
    total += clamped;
  }
  return {
    total: Number(total.toFixed(2)),
    maxTotal: Number(maxTotal.toFixed(2)),
  };
}

/** Check whether two human graders diverge beyond the reliability threshold. */
export function checkInterRaterAgreement(
  primaryScore: number,
  secondRaterScore: number | null,
  threshold = INTER_RATER_DELTA_ALERT,
): { hasSecondRater: boolean; delta: number; needsAdjudication: boolean } {
  if (secondRaterScore === null) {
    return { hasSecondRater: false, delta: 0, needsAdjudication: false };
  }
  const delta = Number(Math.abs(primaryScore - secondRaterScore).toFixed(2));
  return {
    hasSecondRater: true,
    delta,
    needsAdjudication: delta >= threshold,
  };
}

/** Return blind alias when double-blind mode is enabled to prevent grader bias. */
export function getVisibleCandidateName(item: GradingQueueItem, doubleBlind: boolean): string {
  return doubleBlind ? item.blindAlias : item.studentName;
}
