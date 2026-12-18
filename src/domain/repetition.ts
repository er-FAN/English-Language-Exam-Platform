/**
 * Pure, deterministic repetition-control and within-exam adjacency constraint solver.
 *
 * Uses injectable seeded PRNG (Mulberry32) so tests and per-student attempt builds
 * are 100% reproducible given the same seed.
 *
 * Complexity:
 * - Greedy max-constraint placement: O(n^2) worst-case for small exam sections (n ≤ 150).
 * - Bounded 2-opt local repair: capped at MAX_REPAIR_SWAPS so termination is guaranteed.
 */

export interface ExamQuestionItem {
  readonly id: string;
  readonly label: string;
  readonly skill: 'grammar' | 'vocabulary' | 'reading' | 'listening' | 'writing';
  readonly subSkill: string;
  readonly typeKey: string;
  readonly passageId: string | null;
  readonly cefr: 'A2' | 'B1' | 'B2' | 'C1';
  readonly lastSeenDaysAgo: number | null;
  readonly lastSeenExamsAgo: number | null;
}

export interface AdjacencyRules {
  readonly noConsecutiveSkill: boolean;
  readonly noConsecutiveSubSkill: boolean;
  readonly noConsecutiveType: boolean;
  readonly noConsecutivePassage: boolean;
}

export type CooldownFallback = 'warn_admin' | 'oldest_seen_first' | 'relax_rule';

export interface CooldownPolicy {
  readonly cooldownDays: number;
  readonly cooldownExams: number;
  readonly targetCount: number;
  readonly fallback: CooldownFallback;
}

export interface CooldownResult {
  readonly selected: readonly ExamQuestionItem[];
  readonly excludedIds: readonly string[];
  readonly usedFallback: boolean;
  readonly warnings: readonly string[];
}

export interface AdjacencyViolation {
  readonly index: number;
  readonly prevId: string;
  readonly currId: string;
  readonly reasons: readonly string[];
}

export interface ConstraintShuffleResult {
  readonly ordered: readonly ExamQuestionItem[];
  readonly violations: readonly AdjacencyViolation[];
  readonly satisfiable: boolean;
  readonly seed: number;
  readonly repairSwapsUsed: number;
}

const MAX_REPAIR_SWAPS = 200;

/** Mulberry32 deterministic PRNG returning floats in [0, 1). */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle using an injected RNG without mutating input. */
export function deterministicShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Returns all violated adjacency rules between two consecutive questions. */
export function getAdjacencyConflicts(
  prev: ExamQuestionItem,
  curr: ExamQuestionItem,
  rules: AdjacencyRules,
): string[] {
  const conflicts: string[] = [];
  if (rules.noConsecutiveSkill && prev.skill === curr.skill) {
    conflicts.push(`same skill (${curr.skill})`);
  }
  if (rules.noConsecutiveSubSkill && prev.subSkill === curr.subSkill) {
    conflicts.push(`same sub-skill (${curr.subSkill})`);
  }
  if (rules.noConsecutiveType && prev.typeKey === curr.typeKey) {
    conflicts.push(`same type (${curr.typeKey})`);
  }
  if (
    rules.noConsecutivePassage &&
    prev.passageId !== null &&
    curr.passageId !== null &&
    prev.passageId === curr.passageId
  ) {
    conflicts.push(`same passage (${curr.passageId})`);
  }
  return conflicts;
}

/** Inspect an ordered sequence and report all adjacent constraint violations. */
export function findAdjacencyViolations(
  ordered: readonly ExamQuestionItem[],
  rules: AdjacencyRules,
): AdjacencyViolation[] {
  const violations: AdjacencyViolation[] = [];
  for (let i = 1; i < ordered.length; i += 1) {
    const reasons = getAdjacencyConflicts(ordered[i - 1], ordered[i], rules);
    if (reasons.length > 0) {
      violations.push({ index: i, prevId: ordered[i - 1].id, currId: ordered[i].id, reasons });
    }
  }
  return violations;
}

/** Filter pool by cross-exam cooldown and apply configured exhaustion fallback. */
export function applyCrossExamCooldown(
  pool: readonly ExamQuestionItem[],
  policy: CooldownPolicy,
): CooldownResult {
  const eligible: ExamQuestionItem[] = [];
  const blocked: ExamQuestionItem[] = [];

  for (const item of pool) {
    const withinDays = item.lastSeenDaysAgo !== null && item.lastSeenDaysAgo < policy.cooldownDays;
    const withinExams = item.lastSeenExamsAgo !== null && item.lastSeenExamsAgo <= policy.cooldownExams;
    if (withinDays || withinExams) {
      blocked.push(item);
    } else {
      eligible.push(item);
    }
  }

  if (eligible.length >= policy.targetCount) {
    return {
      selected: eligible.slice(0, policy.targetCount),
      excludedIds: blocked.map((b) => b.id),
      usedFallback: false,
      warnings: [],
    };
  }

  const shortage = policy.targetCount - eligible.length;
  if (policy.fallback === 'warn_admin') {
    return {
      selected: eligible,
      excludedIds: blocked.map((b) => b.id),
      usedFallback: true,
      warnings: [`Pool exhausted: ${shortage} slot(s) unfilled. Admin review required before publish.`],
    };
  }

  if (policy.fallback === 'oldest_seen_first') {
    const sortedBlocked = [...blocked].sort(
      (a, b) => (b.lastSeenDaysAgo ?? 0) - (a.lastSeenDaysAgo ?? 0),
    );
    const refill = sortedBlocked.slice(0, shortage);
    return {
      selected: [...eligible, ...refill],
      excludedIds: sortedBlocked.slice(shortage).map((b) => b.id),
      usedFallback: true,
      warnings: [`Fallback (oldest_seen_first): reused ${refill.length} item(s) to meet target count.`],
    };
  }

  const relaxed = blocked.slice(0, shortage);
  return {
    selected: [...eligible, ...relaxed],
    excludedIds: blocked.slice(shortage).map((b) => b.id),
    usedFallback: true,
    warnings: [`Fallback (relax_rule): relaxed cooldown for ${relaxed.length} item(s).`],
  };
}

/** Count how many remaining items share an active conflict attribute with candidate. */
function contentionScore(
  candidate: ExamQuestionItem,
  remaining: readonly ExamQuestionItem[],
  rules: AdjacencyRules,
): number {
  let score = 0;
  for (const other of remaining) {
    if (other.id === candidate.id) continue;
    score += getAdjacencyConflicts(candidate, other, rules).length;
  }
  return score;
}

/**
 * Constraint-based deterministic shuffle with greedy most-constrained selection
 * and bounded 2-opt repair. Never hangs and degrades gracefully with explicit violations.
 */
export function solveConstrainedShuffle(
  items: readonly ExamQuestionItem[],
  rules: AdjacencyRules,
  seed: number,
): ConstraintShuffleResult {
  const rng = createSeededRng(seed);
  const remaining = deterministicShuffle(items, rng);
  const ordered: ExamQuestionItem[] = [];

  while (remaining.length > 0) {
    const prev = ordered.length > 0 ? ordered[ordered.length - 1] : null;
    let bestIdx = 0;
    let bestConflicts = Number.POSITIVE_INFINITY;
    let bestContention = -1;

    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i];
      const conflicts = prev ? getAdjacencyConflicts(prev, candidate, rules).length : 0;
      const contention = contentionScore(candidate, remaining, rules);
      if (
        conflicts < bestConflicts ||
        (conflicts === bestConflicts && contention > bestContention)
      ) {
        bestIdx = i;
        bestConflicts = conflicts;
        bestContention = contention;
      }
    }

    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  // Bounded 2-opt repair pass to eliminate remaining stalled adjacency conflicts.
  let repairSwapsUsed = 0;
  let currentViolations = findAdjacencyViolations(ordered, rules);

  while (currentViolations.length > 0 && repairSwapsUsed < MAX_REPAIR_SWAPS) {
    let improved = false;
    for (let i = 0; i < ordered.length && !improved; i += 1) {
      for (let j = i + 1; j < ordered.length && !improved; j += 1) {
        const swapped = [...ordered];
        const tmp = swapped[i];
        swapped[i] = swapped[j];
        swapped[j] = tmp;
        const candidateViolations = findAdjacencyViolations(swapped, rules);
        if (candidateViolations.length < currentViolations.length) {
          ordered.splice(0, ordered.length, ...swapped);
          currentViolations = candidateViolations;
          repairSwapsUsed += 1;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  return {
    ordered,
    violations: currentViolations,
    satisfiable: currentViolations.length === 0,
    seed,
    repairSwapsUsed,
  };
}
