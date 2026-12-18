import type {
  ExamAssignment,
  ExamDefinition,
  QuestionExposure,
} from '../domain/examBuilder';

/**
 * Deterministic Phase 3 seed exams, assignments, and sample student exposure history.
 * Note: No raw personal exam link tokens are hardcoded here — admins issue them live
 * via Web Crypto CSPRNG so only SHA-256 hashes enter state.
 */
export const SEED_EXAMS: readonly ExamDefinition[] = [
  {
    id: 'exam-ielts-midterm',
    title: 'IELTS B1–B2 Mid-Term Assessment',
    description: 'Balanced grammar, vocabulary, reading, listening, and writing checkpoint for autumn cohorts.',
    status: 'scheduled',
    startsAtIso: '2026-12-20T06:00:00.000Z',
    endsAtIso: '2026-12-22T18:00:00.000Z',
    durationMinutes: 60,
    attemptsAllowed: 1,
    shuffleQuestions: true,
    shuffleOptions: true,
    navigationPolicy: 'free',
    resultsPolicy: 'after_grading',
    integrityPolicy: {
      flagTabSwitches: true,
      flagPasteBurst: true,
      flagWindowBlur: true,
      allowCopyPaste: false,
      riskReviewThreshold: 30,
    },
    cooldownDays: 30,
    cooldownExams: 2,
    cooldownFallback: 'oldest_seen_first',
    adjacencyRules: {
      noConsecutiveSkill: true,
      noConsecutiveSubSkill: true,
      noConsecutiveType: true,
      noConsecutivePassage: true,
    },
    variantBaseSeed: 20261218,
    sections: [
      {
        id: 'sec-core',
        title: 'Core Language & Comprehension',
        instructions: 'Answer all objective questions. Listening tracks enforce a 2-play limit.',
        timeLimitMinutes: 40,
        rules: [
          { id: 'br-1', skill: 'grammar', cefr: 'B1', typeKey: 'any', count: 2, pointsPerItem: 2 },
          { id: 'br-2', skill: 'vocabulary', cefr: 'B2', typeKey: 'any', count: 2, pointsPerItem: 2 },
          { id: 'br-3', skill: 'reading', cefr: 'B2', typeKey: 'reading_group', count: 1, pointsPerItem: 4 },
          { id: 'br-4', skill: 'listening', cefr: 'B1', typeKey: 'listening_group', count: 1, pointsPerItem: 4 },
        ],
      },
      {
        id: 'sec-writing',
        title: 'Structured Writing',
        instructions: 'Write a clear, well-supported response (minimum 40 words).',
        timeLimitMinutes: 20,
        rules: [
          { id: 'br-5', skill: 'writing', cefr: 'C1', typeKey: 'writing_essay', count: 1, pointsPerItem: 10 },
        ],
      },
    ],
    updatedAtIso: '2026-12-18T08:00:00.000Z',
  },
  {
    id: 'exam-placement-b1',
    title: 'General English Placement (B1–B2)',
    description: 'Fast objective screening exam with immediate score release.',
    status: 'draft',
    startsAtIso: '2026-12-23T08:00:00.000Z',
    endsAtIso: '2026-12-28T18:00:00.000Z',
    durationMinutes: 35,
    attemptsAllowed: 1,
    shuffleQuestions: true,
    shuffleOptions: true,
    navigationPolicy: 'forward_only',
    resultsPolicy: 'immediate',
    integrityPolicy: {
      flagTabSwitches: true,
      flagPasteBurst: true,
      flagWindowBlur: true,
      allowCopyPaste: false,
      riskReviewThreshold: 25,
    },
    cooldownDays: 45,
    cooldownExams: 3,
    cooldownFallback: 'warn_admin',
    adjacencyRules: {
      noConsecutiveSkill: true,
      noConsecutiveSubSkill: true,
      noConsecutiveType: true,
      noConsecutivePassage: true,
    },
    variantBaseSeed: 90421,
    sections: [
      {
        id: 'sec-screen',
        title: 'Rapid Screening',
        instructions: 'Forward-only navigation is active for this assessment.',
        timeLimitMinutes: 35,
        rules: [
          { id: 'br-s1', skill: 'grammar', cefr: 'B2', typeKey: 'mcq_single', count: 1, pointsPerItem: 2 },
          { id: 'br-s2', skill: 'vocabulary', cefr: 'B1', typeKey: 'fill_blank', count: 1, pointsPerItem: 2 },
          { id: 'br-s3', skill: 'reading', cefr: 'B1', typeKey: 'tfng', count: 1, pointsPerItem: 2 },
        ],
      },
    ],
    updatedAtIso: '2026-12-17T14:30:00.000Z',
  },
];

export const SEED_ASSIGNMENTS: readonly ExamAssignment[] = [
  {
    id: 'asg-1',
    examId: 'exam-ielts-midterm',
    targetType: 'class',
    targetId: 'cls-ielts-a',
    targetLabel: 'IELTS Academic Cohort A',
    extraTimeMinutes: 0,
    extraAttempts: 0,
    accommodations: '',
    createdAtIso: '2026-12-17T10:00:00.000Z',
  },
  {
    id: 'asg-2',
    examId: 'exam-ielts-midterm',
    targetType: 'student',
    targetId: 'st-102',
    targetLabel: 'Reza Moradi',
    extraTimeMinutes: 15,
    extraAttempts: 1,
    accommodations: 'Approved +15m extended time',
    createdAtIso: '2026-12-17T11:30:00.000Z',
  },
];

export const SEED_EXPOSURES: readonly QuestionExposure[] = [
  { questionId: 'Q-101', lastSeenDaysAgo: 12, lastSeenExamsAgo: 1 },
  { questionId: 'Q-105', lastSeenDaysAgo: 19, lastSeenExamsAgo: 2 },
];
