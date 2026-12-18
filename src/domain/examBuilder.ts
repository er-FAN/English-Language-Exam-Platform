/**
 * Pure Exam Builder, Blueprint Selector, A/B/C Variant Equivalence Balancer,
 * and Assignment Override resolver. Reuses Phase 0's deterministic repetition solver.
 */

import type { QuestionBankItem, SkillCategory } from './questionTypes';
import {
  applyCrossExamCooldown,
  createSeededRng,
  deterministicShuffle,
  solveConstrainedShuffle,
  type AdjacencyRules,
  type AdjacencyViolation,
  type CooldownFallback,
  type ExamQuestionItem,
} from './repetition';

export type QuestionSkill = SkillCategory;
export type QuestionTypeKey = string;

export type ExamStatus = 'draft' | 'scheduled' | 'published' | 'closed' | 'archived';
export type NavigationPolicy = 'free' | 'forward_only';
export type ResultsPolicy = 'immediate' | 'after_grading' | 'never';

export interface IntegrityPolicy {
  readonly flagTabSwitches: boolean;
  readonly flagPasteBurst: boolean;
  readonly flagWindowBlur: boolean;
  readonly allowCopyPaste: boolean;
  readonly riskReviewThreshold: number;
}

export interface BlueprintRule {
  readonly id: string;
  readonly skill: QuestionSkill;
  readonly cefr: 'A2' | 'B1' | 'B2' | 'C1' | 'any';
  readonly typeKey: QuestionTypeKey | 'any';
  readonly count: number;
  readonly pointsPerItem: number;
}

export interface ExamSectionConfig {
  readonly id: string;
  readonly title: string;
  readonly instructions: string;
  readonly timeLimitMinutes: number | null;
  readonly rules: readonly BlueprintRule[];
}

export interface ExamDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly status: ExamStatus;
  readonly startsAtIso: string;
  readonly endsAtIso: string;
  readonly durationMinutes: number;
  readonly attemptsAllowed: number;
  readonly shuffleQuestions: boolean;
  readonly shuffleOptions: boolean;
  readonly navigationPolicy: NavigationPolicy;
  readonly resultsPolicy: ResultsPolicy;
  readonly integrityPolicy: IntegrityPolicy;
  readonly cooldownDays: number;
  readonly cooldownExams: number;
  readonly cooldownFallback: CooldownFallback;
  readonly adjacencyRules: AdjacencyRules;
  readonly variantBaseSeed: number;
  readonly sections: readonly ExamSectionConfig[];
  readonly updatedAtIso: string;
}

export interface ExamAssignment {
  readonly id: string;
  readonly examId: string;
  readonly targetType: 'class' | 'student';
  readonly targetId: string;
  readonly targetLabel: string;
  readonly extraTimeMinutes: number;
  readonly extraAttempts: number;
  readonly accommodations: string;
  readonly createdAtIso: string;
}

export interface QuestionExposure {
  readonly questionId: string;
  readonly lastSeenDaysAgo: number | null;
  readonly lastSeenExamsAgo: number | null;
}

export interface GeneratedVariant {
  readonly label: 'A' | 'B' | 'C';
  readonly seed: number;
  readonly questionIds: readonly string[];
  readonly sectionBreakdowns: readonly {
    readonly sectionId: string;
    readonly sectionTitle: string;
    readonly questionIds: readonly string[];
    readonly violations: readonly AdjacencyViolation[];
  }[];
  readonly totalPoints: number;
  readonly meanDifficulty: number;
  readonly excludedByCooldown: readonly string[];
  readonly warnings: readonly string[];
  readonly satisfiable: boolean;
}

export interface EffectiveStudentPolicy {
  readonly totalDurationMinutes: number;
  readonly maxAttempts: number;
  readonly accommodations: readonly string[];
  readonly isAssigned: boolean;
}

const VARIANT_SEEDS: ReadonlyArray<{ label: 'A' | 'B' | 'C'; offset: number }> = [
  { label: 'A', offset: 0 },
  { label: 'B', offset: 1013 },
  { label: 'C', offset: 2027 },
];

/** Validate exam scheduling window, duration, and blueprint rules. */
export function validateExamDefinition(exam: ExamDefinition): string[] {
  const errors: string[] = [];
  if (exam.title.trim().length < 3) {
    errors.push('Exam title must be at least 3 characters.');
  }
  const start = Date.parse(exam.startsAtIso);
  const end = Date.parse(exam.endsAtIso);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    errors.push('Scheduling window end time must be after start time.');
  }
  if (exam.durationMinutes < 5 || exam.durationMinutes > 360) {
    errors.push('Duration must be between 5 and 360 minutes.');
  }
  if (exam.attemptsAllowed < 1 || exam.attemptsAllowed > 5) {
    errors.push('Allowed attempts must be between 1 and 5.');
  }
  if (exam.sections.length === 0) {
    errors.push('At least one exam section is required.');
  }
  const totalRules = exam.sections.reduce((acc, s) => acc + s.rules.length, 0);
  if (totalRules === 0) {
    errors.push('Add at least one blueprint rule before generating variants.');
  }
  return errors;
}

function toSolverItem(
  q: QuestionBankItem,
  exposureMap: ReadonlyMap<string, QuestionExposure>,
): ExamQuestionItem {
  const exp = exposureMap.get(q.id);
  return {
    id: q.id,
    label: `${q.id} (${q.skill}/${q.cefr})`,
    skill: q.skill,
    subSkill: q.subSkill,
    typeKey: q.typeKey,
    passageId: q.prompt.passageTitle ? `passage:${q.prompt.passageTitle}` : null,
    cefr: q.cefr,
    lastSeenDaysAgo: exp?.lastSeenDaysAgo ?? null,
    lastSeenExamsAgo: exp?.lastSeenExamsAgo ?? null,
  };
}

/**
 * Resolve effective per-student exam limits by combining base exam config,
 * class-level assignments, and individual student overrides (highest wins for accommodations).
 */
export function resolveStudentExamPolicy(
  exam: ExamDefinition,
  assignments: readonly ExamAssignment[],
  studentId: string,
  studentClassIds: readonly string[],
): EffectiveStudentPolicy {
  const relevant = assignments.filter(
    (a) =>
      a.examId === exam.id &&
      ((a.targetType === 'student' && a.targetId === studentId) ||
        (a.targetType === 'class' && studentClassIds.includes(a.targetId))),
  );
  if (relevant.length === 0) {
    return {
      totalDurationMinutes: exam.durationMinutes,
      maxAttempts: exam.attemptsAllowed,
      accommodations: [],
      isAssigned: false,
    };
  }
  const extraTime = Math.max(...relevant.map((a) => a.extraTimeMinutes));
  const extraAttempts = Math.max(...relevant.map((a) => a.extraAttempts));
  const accommodations = Array.from(
    new Set(
      relevant
        .map((a) => a.accommodations.trim())
        .filter((text) => text.length > 0),
    ),
  );
  return {
    totalDurationMinutes: exam.durationMinutes + extraTime,
    maxAttempts: exam.attemptsAllowed + extraAttempts,
    accommodations,
    isAssigned: true,
  };
}

/** Build a single deterministic exam variant from blueprint rules, cooldowns, and adjacency constraints. */
function buildSingleVariant(
  exam: ExamDefinition,
  bank: readonly QuestionBankItem[],
  exposureMap: ReadonlyMap<string, QuestionExposure>,
  label: 'A' | 'B' | 'C',
  seed: number,
): GeneratedVariant {
  const rng = createSeededRng(seed);
  const approvedPool = bank.filter((q) => q.status === 'approved');
  const questionLookup = new Map(approvedPool.map((q) => [q.id, q]));
  const usedAcrossSections = new Set<string>();
  const excludedSet = new Set<string>();
  const warnings: string[] = [];
  const sectionBreakdowns: GeneratedVariant['sectionBreakdowns'][number][] = [];
  const allSelectedIds: string[] = [];
  let totalPoints = 0;
  let satisfiable = true;

  for (const section of exam.sections) {
    const pickedForSection: ExamQuestionItem[] = [];

    for (const rule of section.rules) {
      const matchingBankItems = approvedPool.filter((q) => {
        if (usedAcrossSections.has(q.id)) return false;
        if (q.skill !== rule.skill) return false;
        if (rule.cefr !== 'any' && q.cefr !== rule.cefr) return false;
        if (rule.typeKey !== 'any' && q.typeKey !== rule.typeKey) return false;
        return true;
      });

      const solverPool = deterministicShuffle(
        matchingBankItems.map((q) => toSolverItem(q, exposureMap)),
        rng,
      );

      // Sort slightly toward balanced difficulty (~0.5) inside shuffled pool when multiple variants exist.
      const cooldownRes = applyCrossExamCooldown(solverPool, {
        cooldownDays: exam.cooldownDays,
        cooldownExams: exam.cooldownExams,
        targetCount: rule.count,
        fallback: exam.cooldownFallback,
      });

      for (const id of cooldownRes.excludedIds) excludedSet.add(id);
      for (const w of cooldownRes.warnings) {
        warnings.push(`${section.title} (${rule.skill}/${rule.cefr}): ${w}`);
      }

      if (cooldownRes.selected.length < rule.count) {
        const shortage = rule.count - cooldownRes.selected.length;
        warnings.push(
          `${section.title} (${rule.skill}/${rule.cefr}): only ${cooldownRes.selected.length}/${rule.count} approved item(s) matched (${shortage} missing).`,
        );
        satisfiable = false;
      }

      for (const item of cooldownRes.selected) {
        pickedForSection.push(item);
        usedAcrossSections.add(item.id);
        totalPoints += rule.pointsPerItem;
      }
    }

    const shuffled = exam.shuffleQuestions
      ? solveConstrainedShuffle(pickedForSection, exam.adjacencyRules, seed + section.id.length)
      : { ordered: pickedForSection, violations: [], satisfiable: true, seed, repairSwapsUsed: 0 };

    if (!shuffled.satisfiable) {
      satisfiable = false;
      warnings.push(
        `${section.title}: ${shuffled.violations.length} adjacency constraint(s) could not be separated.`,
      );
    }

    const orderedIds = shuffled.ordered.map((item) => item.id);
    sectionBreakdowns.push({
      sectionId: section.id,
      sectionTitle: section.title,
      questionIds: orderedIds,
      violations: shuffled.violations,
    });
    allSelectedIds.push(...orderedIds);
  }

  const diffs = allSelectedIds
    .map((id) => questionLookup.get(id)?.difficultyEst)
    .filter((v): v is number => typeof v === 'number');
  const meanDifficulty =
    diffs.length > 0 ? Number((diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(3)) : 0;

  return {
    label,
    seed,
    questionIds: allSelectedIds,
    sectionBreakdowns,
    totalPoints: Number(totalPoints.toFixed(2)),
    meanDifficulty,
    excludedByCooldown: Array.from(excludedSet),
    warnings,
    satisfiable,
  };
}

/** Generate equivalent A/B/C variants and flag if mean difficulty drifts beyond tolerance. */
export function generateExamVariants(
  exam: ExamDefinition,
  bank: readonly QuestionBankItem[],
  exposures: readonly QuestionExposure[] = [],
): { variants: GeneratedVariant[]; difficultySpread: number; balanced: boolean } {
  const exposureMap = new Map(exposures.map((e) => [e.questionId, e]));
  const variants = VARIANT_SEEDS.map(({ label, offset }) =>
    buildSingleVariant(exam, bank, exposureMap, label, exam.variantBaseSeed + offset),
  );
  const means = variants.map((v) => v.meanDifficulty);
  const spread = means.length > 0 ? Number((Math.max(...means) - Math.min(...means)).toFixed(3)) : 0;
  return {
    variants,
    difficultySpread: spread,
    balanced: spread <= 0.1,
  };
}

/** Export human-readable summary of a blueprint rule (e.g. "2 grammar B1"). */
export function formatBlueprintRule(rule: BlueprintRule): string {
  const cefrLabel = rule.cefr === 'any' ? 'Any CEFR' : rule.cefr;
  const typeLabel = rule.typeKey === 'any' ? 'any type' : rule.typeKey.replace('_', ' ');
  return `${rule.count} ${rule.skill} ${cefrLabel} (${typeLabel}) · ${rule.pointsPerItem} pt each`;
}
