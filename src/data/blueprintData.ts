import type { ExamQuestionItem } from '../domain/repetition';

export interface PhaseMilestone {
  readonly phase: string;
  readonly titleEn: string;
  readonly titleFa: string;
  readonly status: 'ready' | 'planned';
  readonly scope: string;
}

export const DELIVERY_PHASES: readonly PhaseMilestone[] = [
  { phase: 'Phase 0', titleEn: 'Architecture & Contracts', titleFa: 'معماری و قراردادها', status: 'ready', scope: 'Diagrams, ERD, API matrix, risk scoring, repetition algorithm, performance budget, STRIDE threat model, tooling & CI.' },
  { phase: 'Phase 1', titleEn: 'Scaffold, Auth/RBAC & Admin Shell', titleFa: 'اسکفولد، احراز هویت و پنل ادمین', status: 'planned', scope: 'pnpm monorepo, Docker Compose, CI, Argon2id + mandatory 2FA, student/class CRUD, i18n/RTL + self-hosted Vazirmatn.' },
  { phase: 'Phase 2', titleEn: 'Question Bank & 12 Question Types', titleFa: 'بانک سوال و ۱۲ نوع سوال', status: 'planned', scope: 'Plugin registry (Zod + authoring + renderer + grading strategy), versioning, QTI-lite import/export, MinIO media.' },
  { phase: 'Phase 3', titleEn: 'Exam Builder & Personal Links', titleFa: 'آزمون‌ساز و لینک اختصاصی', status: 'planned', scope: 'Sections, blueprints, repetition-control engine, A/B/C variants, 256-bit hashed links with PIN & device binding.' },
  { phase: 'Phase 4', titleEn: 'Exam Runner & Telemetry Ingest', titleFa: 'اجراگر آزمون و تله‌متری', status: 'planned', scope: 'Offline-tolerant PWA, SW+IndexedDB pre-download, server timer, jittered delta sync, Redis Stream ingest.' },
  { phase: 'Phase 5', titleEn: 'Risk Scoring, Similarity & Grading', titleFa: 'امتیاز ریسک، تشابه و تصحیح', status: 'planned', scope: 'Async workers, MinHash/shingling similarity, integrity case workflow, rubric manual grading & double-marking.' },
  { phase: 'Phase 6', titleEn: 'Analytics & Student History', titleFa: 'تحلیل‌ها و تاریخچه دانش‌آموز', status: 'planned', scope: 'Item p-value/discrimination, distractor analysis, student CEFR profiles, PDF/CSV exports.' },
  { phase: 'Phase 7', titleEn: 'AI Layer, Hardening & k6 Load Tests', titleFa: 'لایه هوش مصنوعی و آزمون بار', status: 'planned', scope: 'Provider-agnostic AI adapter, PII scrubber, 500→800 VU k6 benchmarks, Grafana dashboards, deploy guide.' },
];

export interface ModuleBoundary {
  readonly name: string;
  readonly responsibility: string;
  readonly publicInterface: string;
  readonly dbRole: string;
}

export const MODULE_BOUNDARIES: readonly ModuleBoundary[] = [
  { name: 'identity-access', responsibility: 'Auth, Argon2id, RBAC, mandatory admin 2FA (TOTP/Passkey)', publicInterface: 'AuthService · AuthorizationGuard', dbRole: 'admin / exam' },
  { name: 'students-classes', responsibility: 'CRUD, CSV/XLSX bulk import, classes, join codes, requests', publicInterface: 'StudentService · ClassMembershipService', dbRole: 'admin / exam' },
  { name: 'question-bank', responsibility: 'QuestionTypeRegistry, versioning, media, QTI-lite import/export', publicInterface: 'QuestionTypePlugin · QuestionBankService', dbRole: 'admin / worker' },
  { name: 'exams', responsibility: 'Sections, blueprints, schedules, overrides, integrity policy', publicInterface: 'ExamService · BlueprintSelector', dbRole: 'admin' },
  { name: 'assignments-links', responsibility: '256-bit hashed personal links, PIN challenge, device binding', publicInterface: 'PersonalLinkService · TokenHasher', dbRole: 'admin / exam' },
  { name: 'exam-runtime', responsibility: 'Signed key-free bundle, server timer, idempotent delta sync & submit', publicInterface: 'BundleSigner · TimerPolicy · AttemptRuntime', dbRole: 'exam (RLS)' },
  { name: 'telemetry-integrity', responsibility: 'Redis Stream consumer, signal normalization, risk & similarity port', publicInterface: 'RiskSignal · RiskScorer · SimilarityEngine', dbRole: 'ingest / worker' },
  { name: 'grading-review', responsibility: 'Manual queue, rubrics, double-marking, integrity case workflow', publicInterface: 'GradingService · IntegrityCaseService', dbRole: 'admin / worker' },
  { name: 'analytics', responsibility: 'p-value, discrimination, distractor dist, CEFR student stats', publicInterface: 'ItemAnalyticsCalculator · AnalyticsQuery', dbRole: 'worker / admin' },
  { name: 'ai-agents', responsibility: 'Swappable provider adapter, PII redactor, prompt guard, cost caps', publicInterface: 'AiProvider · PiiRedactor · AgentRegistry', dbRole: 'worker / admin' },
  { name: 'notifications', responsibility: 'Assigned exam, results ready, and integrity decision outbox', publicInterface: 'NotificationDispatcher', dbRole: 'worker / exam' },
  { name: 'audit', responsibility: 'Append-only SHA-256 hash-chained admin/grader action ledger', publicInterface: 'AuditLogger · HashChainVerifier', dbRole: 'admin (INSERT only)' },
];

export interface ErdTableDef {
  readonly name: string;
  readonly domain: string;
  readonly partitioning: string;
  readonly rls: string;
  readonly keyColumns: readonly string[];
  readonly notes: string;
}

export const ERD_TABLES: readonly ErdTableDef[] = [
  { name: 'users', domain: 'identity-access', partitioning: 'None', rls: 'No (hidden from exam role)', keyColumns: ['id (uuid PK)', 'email (unique)', 'password_hash (argon2id)', 'totp_secret_enc', 'mfa_enabled', 'locale'], notes: 'Argon2id hashes; admin accounts require MFA.' },
  { name: 'roles / user_roles', domain: 'identity-access', partitioning: 'None', rls: 'No', keyColumns: ['user_id', 'role_id', 'code (super_admin|admin|author|grader|proctor|student)'], notes: 'RBAC enforced at service layer.' },
  { name: 'classes / class_memberships', domain: 'students-classes', partitioning: 'None', rls: 'Read own memberships', keyColumns: ['id (uuid PK)', 'join_code (unique)', 'auto_approve', 'cefr_target', 'status'], notes: 'Supports join requests with approval workflow.' },
  { name: 'passages', domain: 'question-bank', partitioning: 'None', rls: 'Via v_questions_student_safe', keyColumns: ['id (uuid PK)', 'type (reading|listening)', 'content_html_sanitized', 'media_id', 'cefr_level'], notes: 'DOMPurify sanitized HTML on write and render.' },
  { name: 'questions', domain: 'question-bank', partitioning: 'None', rls: 'Via view only', keyColumns: ['id (uuid PK)', 'type_key', 'passage_id', 'skill', 'sub_skill', 'cefr_level', 'difficulty_est', 'status'], notes: 'Metadata for blueprint selection and analytics.' },
  { name: 'question_versions', domain: 'question-bank', partitioning: 'None', rls: 'REVOKED from exam role', keyColumns: ['id (uuid PK)', 'question_id', 'version_num', 'prompt_payload (jsonb)', 'answer_key (jsonb ISOLATED)', 'scoring_mode'], notes: 'Answer keys never readable by role_exam_api.' },
  { name: 'question_media', domain: 'question-bank', partitioning: 'None', rls: 'Signed URL only', keyColumns: ['id (uuid PK)', 'storage_key', 'mime_type', 'sha256', 'max_plays', 'scan_status'], notes: 'Stored on separate MinIO origin with Range support.' },
  { name: 'exams / exam_sections / exam_blueprints', domain: 'exams', partitioning: 'None', rls: 'Assigned read only', keyColumns: ['id (uuid PK)', 'window_start/end', 'duration_sec', 'grace_sec', 'repetition_policy (jsonb)', 'integrity_policy (jsonb)'], notes: 'Supports variants A/B/C and per-exam overrides.' },
  { name: 'exam_assignments / exam_links', domain: 'assignments-links', partitioning: 'None', rls: 'Owner student only', keyColumns: ['id (uuid PK)', 'token_hash (bytea SHA-256)', 'pin_hash', 'device_hash', 'valid_from/until', 'revoked_at'], notes: 'Raw 256-bit token returned once; hash stored only.' },
  { name: 'attempts', domain: 'exam-runtime', partitioning: 'None', rls: 'YES (student_id = current_user)', keyColumns: ['id (uuid PK)', 'student_id', 'variant_seed (bigint)', 'status', 'started_at', 'deadline_at', 'last_seq', 'bundle_sha256'], notes: 'Server-authoritative deadline cached in Redis.' },
  { name: 'attempt_questions', domain: 'exam-runtime', partitioning: 'None', rls: 'YES (via attempt ownership)', keyColumns: ['attempt_id', 'position (PK)', 'question_version_id', 'option_order (smallint[])', 'variant_params (jsonb)'], notes: 'Freezes seeded per-student ordering.' },
  { name: 'responses', domain: 'exam-runtime', partitioning: 'Monthly range (recorded_at)', rls: 'YES (student_id = current_user)', keyColumns: ['id', 'attempt_id', 'seq', 'idempotency_key', 'answer_payload (jsonb)', 'typing_stats (jsonb)', 'version_num'], notes: 'Append-only versioned delta saves; NO keystrokes.' },
  { name: 'response_grades / rubrics / grading_assignments', domain: 'grading-review', partitioning: 'None', rls: 'Admin/grader only', keyColumns: ['response_id', 'grader_id', 'score', 'rubric_scores (jsonb)', 'is_double_mark', 'override_reason'], notes: 'Supports double-marking and moderation overrides.' },
  { name: 'integrity_events', domain: 'telemetry-integrity', partitioning: 'Monthly range (received_at)', rls: 'Write via worker only', keyColumns: ['id (bigserial)', 'attempt_id', 'event_type (smallint)', 'rel_ms (int)', 'duration_ms', 'meta (jsonb)'], notes: 'Batch-flushed from Redis Stream every 3–5 s.' },
  { name: 'risk_scores / integrity_cases', domain: 'telemetry-integrity', partitioning: 'None', rls: 'Admin/proctor only', keyColumns: ['attempt_id (PK)', 'total_score', 'risk_level', 'breakdown (jsonb)', 'status', 'decision_reason'], notes: 'Explainable human-review workflow; never auto-fail.' },
  { name: 'question_usage_history', domain: 'analytics', partitioning: 'None', rls: 'Admin/worker', keyColumns: ['student_id', 'question_id', 'exam_id', 'seen_at', 'is_correct'], notes: 'Powers cross-exam cooldown queries.' },
  { name: 'item_statistics / student_skill_stats', domain: 'analytics', partitioning: 'None', rls: 'Own stats read only', keyColumns: ['p_value', 'discrimination_index', 'distractor_dist (jsonb)', 'mastery_score'], notes: 'Updated asynchronously by BullMQ workers.' },
  { name: 'ai_jobs', domain: 'ai-agents', partitioning: 'None', rls: 'Admin only', keyColumns: ['agent_key', 'prompt_template_version', 'input_hash', 'redacted_input', 'token_cost_usd', 'reviewed_by'], notes: 'Advisory outputs only; PII stripped prior to call.' },
  { name: 'audit_logs', domain: 'audit', partitioning: 'Yearly archive', rls: 'Admin INSERT-only', keyColumns: ['seq (bigserial)', 'actor_id', 'action', 'before_json', 'after_json', 'prev_hash', 'entry_hash'], notes: 'Append-only SHA-256 hash chain.' },
  { name: 'notifications / settings', domain: 'notifications', partitioning: 'None', rls: 'Recipient read only', keyColumns: ['id', 'user_id', 'kind', 'read_at', 'key', 'value_json'], notes: 'Outbox-driven alerts and global policy defaults.' },
];

export type ApiSurface = 'exam' | 'admin' | 'ingest';

export interface ApiEndpointDef {
  readonly surface: ApiSurface;
  readonly method: 'GET' | 'POST' | 'PATCH';
  readonly path: string;
  readonly auth: string;
  readonly rateLimit: string;
  readonly idempotent: string;
  readonly summary: string;
}

export const API_ENDPOINTS: readonly ApiEndpointDef[] = [
  { surface: 'exam', method: 'POST', path: '/exam/v1/auth/register', auth: 'Public', rateLimit: '5/min/IP', idempotent: 'No', summary: 'Optional email/phone student sign-up with Argon2id.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/auth/login', auth: 'Public', rateLimit: '10/min/IP', idempotent: 'No', summary: 'Sets HttpOnly, Secure, SameSite=Strict session cookie.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/links/exchange', auth: 'Link token', rateLimit: '10/min + 5-fail lock', idempotent: 'No', summary: 'Validates SHA-256 hashed 256-bit token + PIN/birth-year & device hash.' },
  { surface: 'exam', method: 'GET', path: '/exam/v1/attempts/:id/precheck', auth: 'Session/Link', rateLimit: '20/min', idempotent: 'Yes', summary: 'Returns integrity notice, browser check hints & bundle SHA-256.' },
  { surface: 'exam', method: 'GET', path: '/exam/v1/attempts/:id/bundle', auth: 'Session/Link', rateLimit: '5/min/attempt', idempotent: 'Yes', summary: 'Brotli, HMAC-signed, key-free bundle (300 KB–2 MB) for SW/IndexedDB cache.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/attempts/:id/start', auth: 'Session/Link', rateLimit: '5/min/attempt', idempotent: 'Yes', summary: 'Locks server-authoritative started_at & deadline_at in Redis.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/attempts/:id/sync', auth: 'Session/Link', rateLimit: '10/min/attempt', idempotent: 'Yes (seq+key)', summary: 'Combined delta autosave (<5 KB) + telemetry batch + heartbeat.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/attempts/:id/audio-play', auth: 'Session/Link', rateLimit: '20/min/attempt', idempotent: 'No', summary: 'Server-side listening audio play-count ledger.' },
  { surface: 'exam', method: 'POST', path: '/exam/v1/attempts/:id/submit', auth: 'Session/Link', rateLimit: '5/min/attempt', idempotent: 'Yes (key)', summary: 'Enforces grace period, enqueues attempt.finalize (202 Accepted).' },
  { surface: 'exam', method: 'GET', path: '/exam/v1/student/results', auth: 'Session', rateLimit: '30/min', idempotent: 'Yes', summary: 'Keyset-paginated past results respecting exam results_policy.' },
  { surface: 'ingest', method: 'POST', path: '/ingest/v1/events', auth: 'Ingest JWT', rateLimit: '30/min/attempt', idempotent: 'Batch ID', summary: 'Zod-lite write-only push to Redis Stream (<5 ms target).' },
  { surface: 'ingest', method: 'POST', path: '/ingest/v1/beacon', auth: 'Ingest JWT', rateLimit: '10/min/attempt', idempotent: 'Batch ID', summary: 'Compact navigator.sendBeacon endpoint on pagehide.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/auth/mfa/verify', auth: '2FA Step-Up', rateLimit: '5/min/user', idempotent: 'No', summary: 'Mandatory TOTP or Passkey verification for staff subdomain.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/students/import', auth: 'admin+', rateLimit: '10/hr', idempotent: 'Yes', summary: 'CSV/XLSX bulk student import with duplicate detection.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/questions', auth: 'author+', rateLimit: '60/min', idempotent: 'No', summary: 'Creates versioned question with sanitized HTML & isolated answer_key.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/media/upload', auth: 'author+', rateLimit: '30/min', idempotent: 'SHA-256', summary: 'Magic-byte check, size cap, scan hook, upload to MinIO.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/exams/:id/blueprints/preview', auth: 'admin+', rateLimit: '20/min', idempotent: 'Yes', summary: 'Previews cooldown, adjacency solver warnings & A/B/C variants.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/assignments/:id/links/generate', auth: 'admin+', rateLimit: '10/min', idempotent: 'No', summary: 'Generates personal exam links; returns raw tokens ONCE.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/grading/responses/:id/score', auth: 'grader+', rateLimit: '60/min', idempotent: 'Yes', summary: 'Submits rubric score & inline comments; supports double-marking.' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/integrity/cases/:id/decide', auth: 'proctor+', rateLimit: '30/min', idempotent: 'No', summary: 'Human decision (cleared/warning/invalidate/retake) logged in audit chain.' },
  { surface: 'admin', method: 'GET', path: '/admin/v1/analytics/items', auth: 'grader+', rateLimit: '30/min', idempotent: 'Yes', summary: 'Item p-value, discrimination index, distractor analysis (replica-ready).' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/ai/jobs/grade-suggest', auth: 'grader+', rateLimit: '20/min', idempotent: 'Cached hash', summary: 'PII-stripped, advisory rubric scoring suggestion (human-confirmed).' },
  { surface: 'admin', method: 'POST', path: '/admin/v1/audit/verify-chain', auth: 'super_admin', rateLimit: '5/min', idempotent: 'Yes', summary: 'Re-hashes append-only audit_logs to detect tampering.' },
];

export interface StrideEntry {
  readonly category: string;
  readonly threat: string;
  readonly mitigation: string;
  readonly residual: string;
}

export const STRIDE_THREATS: readonly StrideEntry[] = [
  { category: 'Spoofing', threat: 'Forwarded personal exam link', mitigation: '256-bit random token (SHA-256 hash stored only), PIN/birth-year challenge, single-device hash lock, 5-fail lockout, multi-device alert.', residual: 'Low–Medium' },
  { category: 'Spoofing', threat: 'Compromised staff credentials', mitigation: 'Separate admin subdomain, mandatory 2FA (TOTP or Passkey), Argon2id, brute-force limits.', residual: 'Low' },
  { category: 'Tampering', threat: 'Client JS edits timer or fakes submit', mitigation: 'Server-authoritative Redis deadline, reject past deadline + grace, HMAC-signed bundle, append-only responses.', residual: 'Low' },
  { category: 'Repudiation', threat: 'Grader denies changing score or case', mitigation: 'Append-only hash-chained audit_logs (prev_hash → entry_hash), INSERT-only DB privilege, mandatory reason.', residual: 'Very Low' },
  { category: 'Info Disclosure', threat: 'Answer key leaked in bundle or API', mitigation: 'role_exam_api revoked on question_versions; reads v_questions_student_safe view only; automated CI key-leak test.', residual: 'Very Low' },
  { category: 'Info Disclosure', threat: 'IDOR cross-student attempt read', mitigation: 'PostgreSQL Row-Level Security with transaction-local app.current_user_id under PgBouncer.', residual: 'Very Low' },
  { category: 'DoS', threat: '500-user thundering herd at T=0', mitigation: 'Pre-download T-30 to T-10 min into SW + IndexedDB, ±25% sync jitter, Redis Stream buffering, Nginx limits.', residual: 'Low–Medium' },
  { category: 'Elevation', threat: 'Student token replayed on admin API', mitigation: 'Isolated process, subdomain, cookie scope, DB role, and CI RBAC matrix test.', residual: 'Very Low' },
  { category: 'AI Prompt Injection', threat: 'Essay tries to override grading prompt', mitigation: 'Delimited untrusted input, PII scrubber, strict JSON schema output, advisory only (human confirms).', residual: 'Low' },
];

export interface HonestyDisclosure {
  readonly area: string;
  readonly feasibility: 'Infeasible' | 'Unreliable' | 'Estimated' | 'Privacy-Bounded';
  readonly reality: string;
  readonly alternative: string;
}

export const HONESTY_DISCLOSURES: readonly HonestyDisclosure[] = [
  { area: 'iOS / Mobile Screenshot Detection', feasibility: 'Infeasible', reality: 'iOS Safari and Android Chrome do not expose reliable screenshot APIs to web pages.', alternative: 'Disabled (weight 0). Mitigate via per-student seeded randomization, tight pacing, and similarity checks.' },
  { area: 'DevTools Detection', feasibility: 'Unreliable', reality: 'Viewport delta checks false-positive on split-screen, zoom, accessibility magnifiers, and mobile keyboards.', alternative: 'Low-weight supporting signal only (weight 4, cap 8); never flags alone.' },
  { area: 'Second Physical Device', feasibility: 'Infeasible', reality: 'Without camera or OS kiosk software, a browser cannot detect an adjacent phone or laptop.', alternative: 'Blueprint shuffling, cross-exam cooldown, A/B/C variants, and post-hoc wrong-answer correlation.' },
  { area: 'Typing Forensics vs Privacy', feasibility: 'Privacy-Bounded', reality: 'Raw keystroke capture violates privacy minimization and raises compliance risk.', alternative: 'Capture aggregated stats only: inter-key interval avg, burstiness, backspace ratio, paste ratio.' },
  { area: 'Throughput & Latency Figures', feasibility: 'Estimated', reality: 'Analytical projections are NOT verified benchmark measurements.', alternative: 'Measured in Phase 7 via k6 (500 → 800 VUs across start, steady-state, and submit spikes).' },
];

export const REPETITION_SAMPLE_POOL: readonly ExamQuestionItem[] = [
  { id: 'GR-101', label: 'Tenses MCQ', skill: 'grammar', subSkill: 'tenses', typeKey: 'mcq', passageId: null, cefr: 'B1', lastSeenDaysAgo: 6, lastSeenExamsAgo: 1 },
  { id: 'GR-102', label: 'Conditionals Transform', skill: 'grammar', subSkill: 'conditionals', typeKey: 'transform', passageId: null, cefr: 'B2', lastSeenDaysAgo: 14, lastSeenExamsAgo: 2 },
  { id: 'GR-103', label: 'Prepositions Cloze', skill: 'grammar', subSkill: 'prepositions', typeKey: 'cloze', passageId: null, cefr: 'B1', lastSeenDaysAgo: 42, lastSeenExamsAgo: 4 },
  { id: 'VC-201', label: 'Collocations Blank', skill: 'vocabulary', subSkill: 'collocations', typeKey: 'fill_blank', passageId: null, cefr: 'B2', lastSeenDaysAgo: 55, lastSeenExamsAgo: 5 },
  { id: 'VC-202', label: 'Word Formation', skill: 'vocabulary', subSkill: 'word_form', typeKey: 'word_form', passageId: null, cefr: 'B1', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  { id: 'RD-301', label: 'Climate Passage Q1', skill: 'reading', subSkill: 'inference', typeKey: 'tfng', passageId: 'P-CLIMATE', cefr: 'B2', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  { id: 'RD-302', label: 'Climate Passage Q2', skill: 'reading', subSkill: 'headings', typeKey: 'matching', passageId: 'P-CLIMATE', cefr: 'B2', lastSeenDaysAgo: null, lastSeenExamsAgo: null },
  { id: 'LS-401', label: 'Airport Audio Q1', skill: 'listening', subSkill: 'detail', typeKey: 'mcq', passageId: 'L-AIRPORT', cefr: 'B1', lastSeenDaysAgo: 9, lastSeenExamsAgo: 1 },
  { id: 'LS-402', label: 'Lecture Audio Q2', skill: 'listening', subSkill: 'main_idea', typeKey: 'multi_select', passageId: 'L-LECTURE', cefr: 'B2', lastSeenDaysAgo: 68, lastSeenExamsAgo: 6 },
  { id: 'WR-501', label: 'Opinion Essay', skill: 'writing', subSkill: 'argument', typeKey: 'essay', passageId: null, cefr: 'B2', lastSeenDaysAgo: 90, lastSeenExamsAgo: 8 },
];

export const CONTAINER_BUDGET = [
  { name: 'Nginx Edge Proxy', cpu: '0.50 vCPU', ram: '128 / 256 MB', role: 'TLS 1.3, Brotli cache, rate limits' },
  { name: 'Exam API (Fastify)', cpu: '1.00 vCPU', ram: '384 / 768 MB', role: 'Student routes, key-free reads' },
  { name: 'Admin API (Fastify)', cpu: '0.25 vCPU', ram: '256 / 512 MB', role: 'Subdomain + 2FA, staff routes' },
  { name: 'Telemetry Ingest', cpu: '0.25 vCPU', ram: '128 / 256 MB', role: 'Write-only XADD to Redis Stream' },
  { name: 'BullMQ Workers', cpu: '0.50 vCPU', ram: '512 / 1,024 MB', role: 'Flush, risk, similarity, AI, reports' },
  { name: 'PostgreSQL 16', cpu: '1.20 vCPU', ram: '2,048 / 3,072 MB', role: 'JSONB, partitions, RLS, NVMe WAL' },
  { name: 'PgBouncer', cpu: '0.15 vCPU', ram: '64 / 128 MB', role: 'Transaction mode (40 max conns)' },
  { name: 'Redis 7', cpu: '0.25 vCPU', ram: '512 / 1,024 MB', role: 'Sessions, timers, idempotency, Streams' },
  { name: 'MinIO (S3)', cpu: '0.25 vCPU', ram: '256 / 512 MB', role: 'Audio & images, Range requests' },
  { name: 'Prometheus + Grafana', cpu: '0.20 vCPU', ram: '384 / 512 MB', role: 'Metrics, alerts, dashboards' },
] as const;

export const MONOREPO_TREE = `lexicon-assess/
├── apps/
│   ├── exam-api/           # Fastify (role_exam_api + RLS)
│   ├── admin-api/          # Fastify (role_admin_api + 2FA)
│   ├── telemetry-ingest/   # Write-only -> Redis Stream (Rust-ready)
│   ├── workers/            # BullMQ (flush, risk, similarity, AI)
│   └── web/                # React + Vite PWA (Dexie + RTL/LTR)
├── packages/
│   ├── contracts/          # Shared Zod schemas + OpenAPI gen
│   ├── domain-core/        # Pure grading, RNG, repetition, risk
│   ├── db/                 # Drizzle schemas, migrations, RLS
│   ├── modules/            # 12 hexagonal modules
│   ├── ui/                 # Radix primitives + logical CSS
│   └── config/             # Strict ESLint, Prettier, tsconfig
├── infra/                  # docker-compose, nginx, pgbouncer, grafana
├── tests/                  # e2e (Playwright+axe), security, k6 load
└── docs/                   # phase-0 specs + ADRs`;

export const ESLINT_SNIPPET = `export default tseslint.config(
  ...tseslint.configs.strictTypeChecked,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      complexity: ['error', 10],
      'max-lines': ['warn', { max: 300, skipBlankLines: true }],
      'max-lines-per-function': ['warn', { max: 40, skipBlankLines: true }],
      'no-console': 'error',
    },
  },
);`;

export const CI_STAGES = [
  { stage: '1. lint-and-typecheck', detail: 'ESLint strict (complexity ≤ 10), Prettier check, tsc --noEmit across workspaces' },
  { stage: '2. unit-and-property', detail: 'Vitest + fast-check; enforces ≥ 90% domain branch/line coverage, ≥ 80% overall' },
  { stage: '3. integration-and-security', detail: 'Testcontainers Postgres/Redis, migrations, RBAC matrix, RLS SQL proof, key-leak scan' },
  { stage: '4. build-and-scan', detail: 'Turborepo build, pnpm audit --prod, Trivy container image vulnerability scan' },
  { stage: '5. e2e-and-a11y', detail: 'Playwright desktop + mobile (offline reconnect, multi-tab, RTL/LTR) + axe checks' },
  { stage: '6. load-test (optional/tag)', detail: 'k6 500 → 800 VUs (start spike, steady state, submit spike) p95 < 500 ms gate' },
] as const;
