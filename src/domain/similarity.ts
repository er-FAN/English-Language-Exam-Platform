/**
 * Pure, deterministic cross-student similarity detection jobs.
 *
 * Uses word k-shingling + Jaccard similarity for written responses and
 * shared-wrong-answer correlation for objective items. Filters out short
 * boilerplate answers to reduce false positives.
 */

export interface EssaySubmission {
  readonly attemptId: string;
  readonly studentLabel: string;
  readonly questionId: string;
  readonly text: string;
  readonly wrongOptionPairs?: Readonly<Record<string, string>>;
}

export interface SimilarityMatch {
  readonly id: string;
  readonly questionId: string;
  readonly attemptAId: string;
  readonly attemptBId: string;
  readonly labelA: string;
  readonly labelB: string;
  readonly method: 'word_shingle_jaccard' | 'shared_wrong_answers';
  readonly score: number;
  readonly sharedCount: number;
  readonly sharedSamples: readonly string[];
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 0);
}

/** Build a set of word k-grams (default k=3) from normalized text. */
export function buildWordShingles(text: string, k = 3): Set<string> {
  const words = normalizeWords(text);
  const shingles = new Set<string>();
  if (words.length < k) return shingles;
  for (let i = 0; i <= words.length - k; i += 1) {
    shingles.add(words.slice(i, i + k).join(' '));
  }
  return shingles;
}

/** Compute deterministic Jaccard similarity between two written answers (0 to 1). */
export function computeTextSimilarity(
  textA: string,
  textB: string,
  k = 3,
): { score: number; sharedShingles: string[] } {
  const setA = buildWordShingles(textA, k);
  const setB = buildWordShingles(textB, k);
  if (setA.size === 0 || setB.size === 0) return { score: 0, sharedShingles: [] };

  const shared: string[] = [];
  for (const s of setA) {
    if (setB.has(s)) shared.push(s);
  }
  const unionSize = setA.size + setB.size - shared.length;
  const score = unionSize > 0 ? Number((shared.length / unionSize).toFixed(3)) : 0;
  return { score, sharedShingles: shared.slice(0, 6) };
}

/** Compute shared wrong-answer correlation between two students' objective responses. */
export function computeWrongAnswerCorrelation(
  wrongA: Readonly<Record<string, string>>,
  wrongB: Readonly<Record<string, string>>,
): { score: number; sharedQuestionIds: string[] } {
  const keysA = Object.keys(wrongA);
  const keysB = new Set(Object.keys(wrongB));
  if (keysA.length === 0 || keysB.size === 0) return { score: 0, sharedQuestionIds: [] };

  const shared: string[] = [];
  const union = new Set([...keysA, ...keysB]);
  for (const qId of keysA) {
    if (keysB.has(qId) && wrongA[qId] === wrongB[qId]) {
      shared.push(qId);
    }
  }
  const score = union.size > 0 ? Number((shared.length / union.size).toFixed(3)) : 0;
  return { score, sharedQuestionIds: shared };
}

/** Run pairwise similarity scan over submissions and return matches >= threshold sorted descending. */
export function runSimilarityJob(
  submissions: readonly EssaySubmission[],
  options: { readonly minJaccard: number; readonly minWrongCorrelation?: number } = {
    minJaccard: 0.45,
    minWrongCorrelation: 0.65,
  },
): SimilarityMatch[] {
  const matches: SimilarityMatch[] = [];
  const minWrong = options.minWrongCorrelation ?? 0.65;

  for (let i = 0; i < submissions.length; i += 1) {
    for (let j = i + 1; j < submissions.length; j += 1) {
      const a = submissions[i];
      const b = submissions[j];
      if (a.attemptId === b.attemptId || a.questionId !== b.questionId) continue;

      const wordsA = normalizeWords(a.text).length;
      const wordsB = normalizeWords(b.text).length;
      if (wordsA >= 8 && wordsB >= 8) {
        const textRes = computeTextSimilarity(a.text, b.text, 3);
        if (textRes.score >= options.minJaccard) {
          matches.push({
            id: `sim-txt-${a.attemptId}-${b.attemptId}`,
            questionId: a.questionId,
            attemptAId: a.attemptId,
            attemptBId: b.attemptId,
            labelA: a.studentLabel,
            labelB: b.studentLabel,
            method: 'word_shingle_jaccard',
            score: textRes.score,
            sharedCount: textRes.sharedShingles.length,
            sharedSamples: textRes.sharedShingles,
          });
        }
      }

      if (a.wrongOptionPairs && b.wrongOptionPairs) {
        const wrongRes = computeWrongAnswerCorrelation(a.wrongOptionPairs, b.wrongOptionPairs);
        if (wrongRes.score >= minWrong && wrongRes.sharedQuestionIds.length >= 2) {
          matches.push({
            id: `sim-wrg-${a.attemptId}-${b.attemptId}`,
            questionId: 'objective-set',
            attemptAId: a.attemptId,
            attemptBId: b.attemptId,
            labelA: a.studentLabel,
            labelB: b.studentLabel,
            method: 'shared_wrong_answers',
            score: wrongRes.score,
            sharedCount: wrongRes.sharedQuestionIds.length,
            sharedSamples: wrongRes.sharedQuestionIds,
          });
        }
      }
    }
  }

  return matches.sort((x, y) => y.score - x.score);
}
