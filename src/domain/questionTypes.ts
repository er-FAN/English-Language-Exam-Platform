/**
 * Open/Closed plugin registry for all English language exam question types.
 *
 * SOLID compliance:
 * - Open/Closed: adding a new type calls `registry.register(plugin)` without modifying existing types.
 * - Liskov Substitution: every plugin passes the shared contract test suite (`questionTypes.test.ts`).
 * - Security: `toStudentSafeQuestion()` strips answerKey and explanation before client delivery.
 */

export type SkillCategory = 'grammar' | 'vocabulary' | 'reading' | 'listening' | 'writing';
export type CefrGrade = 'A2' | 'B1' | 'B2' | 'C1';
export type QuestionStatus = 'draft' | 'approved' | 'retired';
export type ScoringMode = 'auto' | 'manual' | 'hybrid';

export interface QuestionOption {
  readonly id: string;
  readonly text: string;
}

export interface SubQuestionPrompt {
  readonly id: string;
  readonly stem: string;
  readonly options: readonly QuestionOption[];
}

export interface PromptPayload {
  readonly stem: string;
  readonly instructions?: string;
  readonly options?: readonly QuestionOption[];
  readonly blanks?: readonly { id: string; options?: readonly string[] }[];
  readonly pairsLeft?: readonly { id: string; text: string }[];
  readonly pairsRight?: readonly { id: string; text: string }[];
  readonly sequenceItems?: readonly { id: string; text: string }[];
  readonly keyWord?: string;
  readonly passageTitle?: string;
  readonly passageText?: string;
  readonly audioLabel?: string;
  readonly maxAudioPlays?: number;
  readonly noSeek?: boolean;
  readonly subQuestions?: readonly SubQuestionPrompt[];
  readonly minWords?: number;
  readonly maxWords?: number;
}

export interface AnswerKeyPayload {
  readonly correctOptionIds?: readonly string[];
  readonly tfngValue?: 'true' | 'false' | 'not_given' | 'yes' | 'no';
  readonly acceptedAnswers?: readonly string[];
  readonly caseSensitive?: boolean;
  readonly maxTypoDistance?: number;
  readonly regexPattern?: string;
  readonly blankAnswers?: Readonly<Record<string, readonly string[]>>;
  readonly pairMap?: Readonly<Record<string, string>>;
  readonly orderedIds?: readonly string[];
  readonly subAnswers?: Readonly<Record<string, string>>;
  readonly keywords?: readonly string[];
  readonly rubricLabel?: string;
}

export interface StudentResponseValue {
  readonly selectedIds?: readonly string[];
  readonly tfngValue?: string;
  readonly text?: string;
  readonly blankValues?: Readonly<Record<string, string>>;
  readonly pairSelections?: Readonly<Record<string, string>>;
  readonly orderedIds?: readonly string[];
  readonly subResponses?: Readonly<Record<string, string>>;
}

export interface GradeOutcome {
  readonly score: number;
  readonly maxScore: number;
  readonly status: 'correct' | 'partial' | 'incorrect' | 'pending_manual';
  readonly feedback: string;
}

export interface QuestionBankItem {
  readonly id: string;
  readonly typeKey: string;
  readonly skill: SkillCategory;
  readonly subSkill: string;
  readonly cefr: CefrGrade;
  readonly difficultyEst: number;
  readonly tags: readonly string[];
  readonly versionNum: number;
  readonly status: QuestionStatus;
  readonly author: string;
  readonly maxScore: number;
  readonly prompt: PromptPayload;
  readonly answerKey: AnswerKeyPayload;
  readonly explanation: string;
  readonly updatedAtIso: string;
}

/** Key-free projection safe to serialize to student browsers. */
export interface StudentSafeQuestion {
  readonly id: string;
  readonly typeKey: string;
  readonly skill: SkillCategory;
  readonly cefr: CefrGrade;
  readonly versionNum: number;
  readonly maxScore: number;
  readonly scoringMode: ScoringMode;
  readonly prompt: PromptPayload;
}

export interface QuestionTypePlugin {
  readonly typeKey: string;
  readonly labelEn: string;
  readonly labelFa: string;
  readonly scoringMode: ScoringMode;
  readonly validatePrompt: (prompt: PromptPayload) => string | null;
  readonly grade: (
    prompt: PromptPayload,
    answerKey: AnswerKeyPayload,
    response: StudentResponseValue,
    maxScore: number,
  ) => GradeOutcome;
}

/** Explicitly out of scope per product goals (no microphone permissions). */
export const OUT_OF_SCOPE_QUESTION_TYPES = [
  { typeKey: 'speaking', reason: 'Out of scope (no microphone permission). Architecture stays plugin-ready.' },
] as const;

/** Normalize whitespace and optional casing for deterministic text grading. */
export function normalizeTextAnswer(raw: string, caseSensitive: boolean = false): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}

/** Compute bounded Levenshtein edit distance for spelling-tolerant gap-fill grading. */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function matchesAcceptedText(raw: string, key: AnswerKeyPayload): boolean {
  const normalized = normalizeTextAnswer(raw, key.caseSensitive);
  if (!normalized) return false;

  if (key.regexPattern && normalized.length <= 200) {
    try {
      const flags = key.caseSensitive ? '' : 'i';
      if (new RegExp(key.regexPattern, flags).test(normalized)) return true;
    } catch {
      // Malformed regex falls back safely to accepted list comparison.
    }
  }

  const maxDist = Math.max(0, key.maxTypoDistance ?? 0);
  const accepted = key.acceptedAnswers ?? [];
  return accepted.some((acc) => {
    const target = normalizeTextAnswer(acc, key.caseSensitive);
    if (normalized === target) return true;
    return maxDist > 0 && target.length >= 4 && levenshteinDistance(normalized, target) <= maxDist;
  });
}

function clampScore(score: number, maxScore: number): number {
  const rounded = Math.round(Math.max(0, Math.min(maxScore, score)) * 100) / 100;
  return rounded;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function gradeTextSingle(
  key: AnswerKeyPayload,
  response: StudentResponseValue,
  maxScore: number,
): GradeOutcome {
  const raw = response.text ?? '';
  if (!raw.trim()) return { score: 0, maxScore, status: 'incorrect', feedback: 'No answer provided.' };
  const ok = matchesAcceptedText(raw, key);
  return ok
    ? { score: maxScore, maxScore, status: 'correct', feedback: 'Matched accepted answer rule.' }
    : { score: 0, maxScore, status: 'incorrect', feedback: 'Does not match accepted answers.' };
}

function gradeMap(
  expected: Readonly<Record<string, string | readonly string[]>> | undefined,
  actual: Readonly<Record<string, string>> | undefined,
  maxScore: number,
  caseSensitive: boolean,
): GradeOutcome {
  const keys = Object.keys(expected ?? {});
  if (keys.length === 0) return { score: 0, maxScore, status: 'incorrect', feedback: 'No key defined.' };
  let hits = 0;
  for (const k of keys) {
    const given = normalizeTextAnswer(actual?.[k] ?? '', caseSensitive);
    const target = expected?.[k];
    if (Array.isArray(target)) {
      if (target.some((t) => normalizeTextAnswer(t, caseSensitive) === given)) hits += 1;
    } else if (typeof target === 'string' && normalizeTextAnswer(target, caseSensitive) === given && given !== '') {
      hits += 1;
    }
  }
  const score = clampScore((hits / keys.length) * maxScore, maxScore);
  const status = hits === keys.length ? 'correct' : hits > 0 ? 'partial' : 'incorrect';
  return { score, maxScore, status, feedback: `${hits} of ${keys.length} item(s) matched.` };
}

const requireStem = (prompt: PromptPayload): string | null =>
  prompt.stem.trim().length >= 3 ? null : 'Question stem must be at least 3 characters.';

const BUILTIN_PLUGINS: readonly QuestionTypePlugin[] = [
  {
    typeKey: 'mcq_single',
    labelEn: 'Multiple Choice (Single)',
    labelFa: 'چندگزینه‌ای (تک‌پاسخ)',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.options?.length ?? 0) >= 2 ? null : 'Provide at least 2 options.'),
    grade: (_p, key, res, maxScore) => {
      const picked = res.selectedIds?.[0];
      if (!picked) return { score: 0, maxScore, status: 'incorrect', feedback: 'No option selected.' };
      const ok = (key.correctOptionIds ?? []).includes(picked);
      return { score: ok ? maxScore : 0, maxScore, status: ok ? 'correct' : 'incorrect', feedback: ok ? 'Correct option.' : 'Incorrect option.' };
    },
  },
  {
    typeKey: 'mcq_multi',
    labelEn: 'Multiple Select',
    labelFa: 'چندگزینه‌ای (چندپاسخ)',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.options?.length ?? 0) >= 3 ? null : 'Provide at least 3 options.'),
    grade: (_p, key, res, maxScore) => {
      const correct = new Set(key.correctOptionIds ?? []);
      const picked = new Set(res.selectedIds ?? []);
      if (picked.size === 0 || correct.size === 0) return { score: 0, maxScore, status: 'incorrect', feedback: 'No selection.' };
      let net = 0;
      for (const id of picked) net += correct.has(id) ? 1 : -0.5;
      const ratio = Math.max(0, net / correct.size);
      const score = clampScore(ratio * maxScore, maxScore);
      const status = score === maxScore ? 'correct' : score > 0 ? 'partial' : 'incorrect';
      return { score, maxScore, status, feedback: `Selected ${picked.size} option(s).` };
    },
  },
  {
    typeKey: 'tfng',
    labelEn: 'True / False / Not Given',
    labelFa: 'درست / نادرست / ذکرنشده',
    scoringMode: 'auto',
    validatePrompt: requireStem,
    grade: (_p, key, res, maxScore) => {
      const given = (res.tfngValue ?? '').toLowerCase();
      if (!given) return { score: 0, maxScore, status: 'incorrect', feedback: 'No choice selected.' };
      const ok = given === (key.tfngValue ?? '').toLowerCase();
      return { score: ok ? maxScore : 0, maxScore, status: ok ? 'correct' : 'incorrect', feedback: ok ? 'Correct classification.' : 'Incorrect classification.' };
    },
  },
  {
    typeKey: 'fill_blank',
    labelEn: 'Fill in the Blank',
    labelFa: 'جای خالی',
    scoringMode: 'auto',
    validatePrompt: requireStem,
    grade: (_p, key, res, maxScore) => gradeTextSingle(key, res, maxScore),
  },
  {
    typeKey: 'cloze',
    labelEn: 'Cloze Passage',
    labelFa: 'متن کلوز',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.blanks?.length ?? 0) >= 1 ? null : 'Define at least 1 blank.'),
    grade: (_p, key, res, maxScore) => gradeMap(key.blankAnswers, res.blankValues, maxScore, Boolean(key.caseSensitive)),
  },
  {
    typeKey: 'word_formation',
    labelEn: 'Word Formation / Transform',
    labelFa: 'ساختار واژه / بازنویسی',
    scoringMode: 'auto',
    validatePrompt: requireStem,
    grade: (_p, key, res, maxScore) => gradeTextSingle(key, res, maxScore),
  },
  {
    typeKey: 'error_correction',
    labelEn: 'Error Correction',
    labelFa: 'تشخیص و اصلاح خطا',
    scoringMode: 'auto',
    validatePrompt: requireStem,
    grade: (_p, key, res, maxScore) => gradeTextSingle(key, res, maxScore),
  },
  {
    typeKey: 'matching',
    labelEn: 'Matching Pairs',
    labelFa: 'تطبیق گزینه‌ها',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.pairsLeft?.length ?? 0) >= 2 && (p.pairsRight?.length ?? 0) >= 2 ? null : 'Provide at least 2 left and right items.'),
    grade: (_p, key, res, maxScore) => gradeMap(key.pairMap, res.pairSelections, maxScore, true),
  },
  {
    typeKey: 'ordering',
    labelEn: 'Sentence / Paragraph Ordering',
    labelFa: 'مرتب‌سازی جملات',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.sequenceItems?.length ?? 0) >= 2 ? null : 'Provide at least 2 sequence items.'),
    grade: (_p, key, res, maxScore) => {
      const target = key.orderedIds ?? [];
      const actual = res.orderedIds ?? [];
      if (target.length === 0 || actual.length === 0) return { score: 0, maxScore, status: 'incorrect', feedback: 'No ordering submitted.' };
      let matched = 0;
      for (let i = 0; i < target.length; i += 1) {
        if (actual[i] === target[i]) matched += 1;
      }
      const score = clampScore((matched / target.length) * maxScore, maxScore);
      const status = matched === target.length ? 'correct' : matched > 0 ? 'partial' : 'incorrect';
      return { score, maxScore, status, feedback: `${matched}/${target.length} positions exact.` };
    },
  },
  {
    typeKey: 'reading_group',
    labelEn: 'Reading Passage Group',
    labelFa: 'درک مطلب (متن مشترک)',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.subQuestions?.length ?? 0) >= 1 ? null : 'Add at least 1 sub-question.'),
    grade: (_p, key, res, maxScore) => gradeMap(key.subAnswers, res.subResponses, maxScore, true),
  },
  {
    typeKey: 'listening_group',
    labelEn: 'Listening Audio Group',
    labelFa: 'شنیداری (با محدودیت پخش)',
    scoringMode: 'auto',
    validatePrompt: (p) => requireStem(p) ?? ((p.maxAudioPlays ?? 0) >= 1 ? null : 'Specify max audio play count.'),
    grade: (_p, key, res, maxScore) => gradeMap(key.subAnswers, res.subResponses, maxScore, true),
  },
  {
    typeKey: 'short_answer',
    labelEn: 'Short Answer (Hybrid)',
    labelFa: 'پاسخ کوتاه (ترکیبی)',
    scoringMode: 'hybrid',
    validatePrompt: requireStem,
    grade: (_p, key, res, maxScore) => {
      const text = normalizeTextAnswer(res.text ?? '');
      if (!text) return { score: 0, maxScore, status: 'incorrect', feedback: 'No answer provided.' };
      const kws = (key.keywords ?? []).map((k) => normalizeTextAnswer(k));
      if (kws.length === 0) return { score: 0, maxScore, status: 'pending_manual', feedback: 'Queued for manual grading.' };
      const hits = kws.filter((k) => text.includes(k)).length;
      if (hits === kws.length) return { score: maxScore, maxScore, status: 'correct', feedback: `Matched all ${kws.length} required keywords.` };
      return {
        score: clampScore((hits / kws.length) * maxScore, maxScore),
        maxScore,
        status: 'pending_manual',
        feedback: `Matched ${hits}/${kws.length} keywords — provisional score, manual review recommended.`,
      };
    },
  },
  {
    typeKey: 'writing_essay',
    labelEn: 'Writing / Essay (Rubric)',
    labelFa: 'نگارش / انشا (روبریک)',
    scoringMode: 'manual',
    validatePrompt: requireStem,
    grade: (p, _key, res, maxScore) => {
      const words = countWords(res.text ?? '');
      if (words === 0) return { score: 0, maxScore, status: 'incorrect', feedback: 'Essay is empty.' };
      const min = p.minWords ?? 0;
      const note = words < min ? `Below minimum (${words}/${min} words). ` : `${words} words. `;
      return { score: 0, maxScore, status: 'pending_manual', feedback: `${note}Queued for rubric-based human grading.` };
    },
  },
];

/** Open/Closed registry holding all registered question type plugins. */
export class QuestionTypeRegistry {
  private readonly plugins = new Map<string, QuestionTypePlugin>();

  /** Register a new question type without altering existing implementations. */
  register(plugin: QuestionTypePlugin): void {
    this.plugins.set(plugin.typeKey, plugin);
  }

  get(typeKey: string): QuestionTypePlugin | undefined {
    return this.plugins.get(typeKey);
  }

  list(): readonly QuestionTypePlugin[] {
    return Array.from(this.plugins.values());
  }
}

export function createDefaultQuestionTypeRegistry(): QuestionTypeRegistry {
  const registry = new QuestionTypeRegistry();
  for (const plugin of BUILTIN_PLUGINS) registry.register(plugin);
  return registry;
}

export const DEFAULT_QUESTION_TYPE_REGISTRY = createDefaultQuestionTypeRegistry();

/** Strictly strip answerKey and explanation to construct a student-safe payload. */
export function toStudentSafeQuestion(
  item: QuestionBankItem,
  registry: QuestionTypeRegistry = DEFAULT_QUESTION_TYPE_REGISTRY,
): StudentSafeQuestion {
  const plugin = registry.get(item.typeKey);
  return {
    id: item.id,
    typeKey: item.typeKey,
    skill: item.skill,
    cefr: item.cefr,
    versionNum: item.versionNum,
    maxScore: item.maxScore,
    scoringMode: plugin?.scoringMode ?? 'manual',
    prompt: structuredClone(item.prompt),
  };
}

/** Detect duplicate questions across the bank by normalized stem text. */
export function findDuplicateQuestions(items: readonly QuestionBankItem[]): readonly (readonly string[])[] {
  const byStem = new Map<string, string[]>();
  for (const item of items) {
    const key = normalizeTextAnswer(item.prompt.stem)
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (key.length < 6) continue;
    byStem.set(key, [...(byStem.get(key) ?? []), item.id]);
  }
  return Array.from(byStem.values()).filter((ids) => ids.length > 1);
}

/** Export bank items into QTI-lite JSON envelope for archival or import. */
export function exportQuestionBankJson(items: readonly QuestionBankItem[]): string {
  return JSON.stringify(
    {
      format: 'lexicon-qti-lite-v1',
      exportedAt: new Date().toISOString(),
      itemCount: items.length,
      items,
    },
    null,
    2,
  );
}
