import type {
  AiAgentConfig,
  PromptTemplateRecord,
} from '../domain/aiAgentLayer';

export const SEED_AI_AGENT_CONFIGS: readonly AiAgentConfig[] = [
  {
    agentKey: 'writing_scoring_suggestion',
    label: 'Writing Rubric Suggestions',
    description: 'Draft IELTS 4-criterion rubric feedback (always human-confirmed).',
    enabled: true,
    providerAdapter: 'local_self_hosted',
    dailyTokenCap: 250000,
    monthlyUsdCap: 15,
    requiresHumanConfirmation: true,
  },
  {
    agentKey: 'question_draft_generator',
    label: 'Draft Question Generator',
    description: 'Generates draft items and distractors for academic approval.',
    enabled: true,
    providerAdapter: 'local_self_hosted',
    dailyTokenCap: 150000,
    monthlyUsdCap: 12,
    requiresHumanConfirmation: true,
  },
  {
    agentKey: 'integrity_case_summary',
    label: 'Integrity Case Summary',
    description: 'Neutral synthesis of telemetry signals; never accuses or auto-fails.',
    enabled: true,
    providerAdapter: 'local_self_hosted',
    dailyTokenCap: 100000,
    monthlyUsdCap: 8,
    requiresHumanConfirmation: true,
  },
  {
    agentKey: 'student_study_feedback',
    label: 'Personalized Study Feedback',
    description: 'Actionable English study plan from released skill scores only.',
    enabled: false,
    providerAdapter: 'local_self_hosted',
    dailyTokenCap: 120000,
    monthlyUsdCap: 10,
    requiresHumanConfirmation: true,
  },
];

export const SEED_PROMPT_TEMPLATES: readonly PromptTemplateRecord[] = [
  {
    id: 'tpl-writing-v1',
    agentKey: 'writing_scoring_suggestion',
    version: 1,
    status: 'retired',
    systemPrompt:
      'Suggest IELTS writing scores strictly using the 4 criteria (0–2.5 each). Human grader confirms final mark.',
    userTemplate: 'Essay: {{redacted_text}}',
  },
  {
    id: 'tpl-writing-v2',
    agentKey: 'writing_scoring_suggestion',
    version: 2,
    status: 'active',
    systemPrompt:
      'Provide advisory IELTS rubric bands (Task, Coherence, Lexical, Grammar, 0–2.5 ea) and 2 concise coaching notes. Never assign a final grade.',
    userTemplate: 'CEFR: {{cefr}} | WordCount: {{words}} | Essay: {{redacted_text}}',
  },
  {
    id: 'tpl-question-v1',
    agentKey: 'question_draft_generator',
    version: 1,
    status: 'active',
    systemPrompt:
      'Generate draft English assessment items with 1 key and 3 plausible distractors. Output always enters draft status for human approval.',
    userTemplate: 'Skill: {{skill}} | CEFR: {{cefr}} | Topic: {{redacted_text}}',
  },
  {
    id: 'tpl-integrity-v1',
    agentKey: 'integrity_case_summary',
    version: 1,
    status: 'active',
    systemPrompt:
      'Summarize exam integrity telemetry neutrally. Never accuse or recommend auto-fail; human reviewer decides.',
    userTemplate: 'Signals: {{redacted_text}}',
  },
  {
    id: 'tpl-study-v1',
    agentKey: 'student_study_feedback',
    version: 1,
    status: 'active',
    systemPrompt:
      'Produce encouraging, concrete English study tips based on skill percentages without revealing withheld grades.',
    userTemplate: 'Skills: {{redacted_text}}',
  },
];
