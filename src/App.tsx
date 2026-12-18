import { useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { COPY, NAV_ITEMS, type Locale, type NavSectionId } from './data/i18n';
import { SEED_CLASSES, SEED_JOIN_REQUESTS, SEED_STUDENTS } from './data/phase1Seed';
import { SEED_QUESTIONS } from './data/phase2Seed';
import { SEED_ASSIGNMENTS, SEED_EXAMS, SEED_EXPOSURES } from './data/phase3Seed';
import {
  SEED_GRADING_QUEUE,
  SEED_INTEGRITY_CASES,
  SEED_SIMILARITY_SUBMISSIONS,
} from './data/phase5Seed';
import { checkAuthorization, type RoleCode } from './domain/authRbac';
import { appendAuditEntry, type AuditEntry } from './domain/auditChain';
import type { ExamAssignment, ExamDefinition } from './domain/examBuilder';
import type { IntegrityCaseRecord } from './domain/integrityCases';
import type { GradingQueueItem } from './domain/manualGrading';
import type { PersonalExamLinkRecord } from './domain/personalLinks';
import type { QuestionBankItem } from './domain/questionTypes';
import {
  findDuplicateStudents,
  type ClassRecord,
  type JoinRequestRecord,
  type StudentRecord,
} from './domain/studentsClasses';
import { AdminLoginGate } from './components/phase1/AdminLoginGate';
import { StudentsView } from './components/phase1/StudentsView';
import { ClassesView } from './components/phase1/ClassesView';
import { RbacAndAuditView } from './components/phase1/RbacAndAuditView';
import { QuestionBankView } from './components/phase2/QuestionBankView';
import { ExamBuilderView } from './components/phase3/ExamBuilderView';
import { ExamRunnerView } from './components/phase4/ExamRunnerView';
import { IntegrityAndGradingView } from './components/phase5/IntegrityAndGradingView';
import { AnalyticsView } from './components/phase6/AnalyticsView';
import { AiAndOpsView } from './components/phase7/AiAndOpsView';
import { OverviewSection } from './components/OverviewSection';
import { ArchitectureSection } from './components/ArchitectureSection';
import { ErdAndApiSection } from './components/ErdAndApiSection';
import { RiskLabSection } from './components/RiskLabSection';
import { RepetitionLabSection } from './components/RepetitionLabSection';
import { PerformanceSection } from './components/PerformanceSection';
import { SecurityAndToolingSection } from './components/SecurityAndToolingSection';

type Phase1View = 'dashboard' | 'questions' | 'exams' | 'runner' | 'integrity' | 'analytics' | 'ops' | 'students' | 'classes' | 'rbac' | 'audit';
type ActiveView = { readonly group: 'p1'; readonly id: Phase1View } | { readonly group: 'p0'; readonly id: NavSectionId };

const P1_NAV: readonly { id: Phase1View; labelEn: string; labelFa: string }[] = [
  { id: 'dashboard', labelEn: 'Admin Dashboard', labelFa: 'داشبورد مدیریت' },
  { id: 'questions', labelEn: 'Question Bank', labelFa: 'بانک سوالات' },
  { id: 'exams', labelEn: 'Exams & Links', labelFa: 'آزمون‌ها و لینک‌ها' },
  { id: 'runner', labelEn: 'Exam Runner', labelFa: 'اجرای آزمون' },
  { id: 'integrity', labelEn: 'Integrity & Grading', labelFa: 'سلامت و نمره‌دهی' },
  { id: 'analytics', labelEn: 'Analytics & History', labelFa: 'تحلیل و سوابق' },
  { id: 'ops', labelEn: 'AI & Operations', labelFa: 'هوش مصنوعی و عملیات' },
  { id: 'students', labelEn: 'Students', labelFa: 'دانش‌آموزان' },
  { id: 'classes', labelEn: 'Classes & Requests', labelFa: 'کلاس‌ها و درخواست‌ها' },
  { id: 'rbac', labelEn: 'RBAC Matrix', labelFa: 'ماتریس دسترسی' },
  { id: 'audit', labelEn: 'Audit Log', labelFa: 'لاگ ممیزی' },
];

export default function App() {
  const autoStart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [locale, setLocale] = useState<Locale>('en');
  const [calendar, setCalendar] = useState<'gregorian' | 'jalali'>('gregorian');
  const [session, setSession] = useState<{ email: string; role: RoleCode; mfaVerified: boolean } | null>(
    autoStart ? { email: 'admin@lexicon.edu', role: 'super_admin', mfaVerified: true } : null,
  );
  const [view, setView] = useState<ActiveView>({ group: 'p1', id: 'dashboard' });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([...SEED_STUDENTS]);
  const [classes, setClasses] = useState<ClassRecord[]>([...SEED_CLASSES]);
  const [requests, setRequests] = useState<JoinRequestRecord[]>([...SEED_JOIN_REQUESTS]);
  const [questions, setQuestions] = useState<QuestionBankItem[]>([...SEED_QUESTIONS]);
  const [exams, setExams] = useState<ExamDefinition[]>([...SEED_EXAMS]);
  const [assignments, setAssignments] = useState<ExamAssignment[]>([...SEED_ASSIGNMENTS]);
  const [personalLinks, setPersonalLinks] = useState<PersonalExamLinkRecord[]>([]);
  const [integrityCases, setIntegrityCases] = useState<IntegrityCaseRecord[]>([...SEED_INTEGRITY_CASES]);
  const [gradingQueue, setGradingQueue] = useState<GradingQueueItem[]>([...SEED_GRADING_QUEUE]);
  const [auditChain, setAuditChain] = useState<AuditEntry[]>([]);

  const isRtl = locale === 'fa';
  const copy = COPY[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
  }, [locale, isRtl]);

  useEffect(() => {
    if (auditChain.length > 0) return;
    void (async () => {
      const genesis = await appendAuditEntry([], {
        actorId: 'system',
        actorRole: 'super_admin',
        action: 'phase1.seeded',
        entityType: 'system',
        entityId: 'bootstrap',
        summary: 'Initialized Phase 1 roles, classes, students, and join requests.',
        reason: 'Sandbox seed',
        createdAtIso: '2026-12-18T08:00:00.000Z',
      });
      setAuditChain([genesis]);
    })();
  }, [auditChain.length]);

  const recordAudit = (action: string, entityType: string, entityId: string, summary: string) => {
    if (!session) return;
    void (async () => {
      const next = await appendAuditEntry(auditChain, {
        actorId: session.email,
        actorRole: session.role,
        action,
        entityType,
        entityId,
        summary,
        reason: 'Admin action',
        createdAtIso: new Date().toISOString(),
      });
      setAuditChain((prev) => [...prev, next]);
    })();
  };

  if (!session) {
    return (
      <AdminLoginGate
        locale={locale}
        onToggleLocale={() => setLocale((l) => (l === 'en' ? 'fa' : 'en'))}
        onAuthenticated={(email, role) => {
          setSession({ email, role, mfaVerified: true });
          void (async () => {
            const entry = await appendAuditEntry(auditChain, {
              actorId: email,
              actorRole: role,
              action: 'auth.mfa_verified',
              entityType: 'session',
              entityId: email,
              summary: `${role} completed mandatory RFC 6238 TOTP 2FA step-up.`,
              reason: 'Staff login',
              createdAtIso: new Date().toISOString(),
            });
            setAuditChain((prev) => [...prev, entry]);
          })();
        }}
      />
    );
  }

  const actor = { userId: session.email, role: session.role, mfaVerified: session.mfaVerified };
  const canWriteQuestions = checkAuthorization(actor, 'questions:write').allowed;
  const canManageExams = checkAuthorization(actor, 'exams:manage').allowed;
  const canWriteStudents = checkAuthorization(actor, 'students:write').allowed;
  const canMergeStudents = checkAuthorization(actor, 'students:merge').allowed;
  const canManageClasses = checkAuthorization(actor, 'classes:manage').allowed;

  const activeStudents = students.filter((s) => s.status === 'active').length;
  const pendingRequests = requests.filter((r) => r.status === 'pending').length;
  const duplicateCount = findDuplicateStudents(students).length;

  const navigate = (next: ActiveView) => {
    setView(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNavOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 lg:hidden shrink-0"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <span className="whitespace-nowrap shrink-0 text-sm font-semibold tracking-tight text-slate-900">
            {copy.brand}
          </span>
          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">/</span>
          <span className="hidden truncate text-xs text-slate-600 sm:inline font-mono">
            {session.role}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCalendar((c) => (c === 'gregorian' ? 'jalali' : 'gregorian'))}
            className="hidden sm:inline-flex whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {calendar === 'gregorian' ? 'Jalali' : 'Gregorian'}
          </button>
          <button
            type="button"
            onClick={() => setLocale((l) => (l === 'en' ? 'fa' : 'en'))}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copy.toggleDirLabel}
          </button>
          <button
            type="button"
            onClick={() => setSession(null)}
            aria-label="Sign out"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isRtl ? 'خروج' : 'Sign out'}</span>
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1440px]">
        <nav
          aria-label="Primary navigation"
          className={`${
            mobileNavOpen ? 'block fixed inset-x-0 top-14 bottom-0 z-20 bg-white overflow-y-auto' : 'hidden'
          } w-full shrink-0 border-e border-slate-200 bg-slate-50/40 p-4 lg:block lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:overflow-y-auto`}
        >
          <p className="mb-2 px-2 text-xs font-medium text-slate-500">
            {isRtl ? 'پنل مدیریت' : 'Admin Workspace'}
          </p>
          <ul className="space-y-1">
            {P1_NAV.map((item) => {
              const active = view.group === 'p1' && view.id === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate({ group: 'p1', id: item.id })}
                    className={`w-full whitespace-nowrap rounded-md px-3 py-2 text-start text-sm transition-colors ${
                      active ? 'bg-blue-50 font-semibold text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {isRtl ? item.labelFa : item.labelEn}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="mb-2 px-2 text-xs font-medium text-slate-500">
              {isRtl ? 'مستندات فاز صفر' : 'Phase 0 Blueprint'}
            </p>
            <ul className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const active = view.group === 'p0' && view.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate({ group: 'p0', id: item.id })}
                      className={`w-full whitespace-nowrap rounded-md px-3 py-1.5 text-start text-xs transition-colors ${
                        active ? 'bg-blue-50 font-semibold text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {isRtl ? item.labelFa : item.labelEn}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          {view.group === 'p1' && view.id === 'dashboard' && (
            <div className="space-y-10">
              <section className="space-y-2">
                <p className="text-xs font-medium text-blue-700">
                  Phase 7 · AI Agent Layer, Hardening, Load Tests &amp; Deployment
                </p>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
                  {isRtl ? 'مرکز مدیریت آزمون' : 'Admin Operations Shell'}
                </h1>
                <p className="max-w-3xl text-sm text-slate-600">
                  Signed in as <strong className="font-mono">{session.email}</strong> ({session.role},
                  2FA verified). Real state transitions write to the SHA-256 hash-chained audit
                  ledger.
                </p>
              </section>

              <section className="grid grid-cols-2 gap-6 border-y border-slate-200 py-6 lg:grid-cols-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Active Students</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">{activeStudents}</p>
                  <p className="text-xs text-slate-500">{duplicateCount} duplicate group(s)</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Active Classes</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {classes.filter((c) => !c.archived).length}
                  </p>
                  <p className="text-xs text-slate-500">Join codes enabled</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Pending Join Requests</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">{pendingRequests}</p>
                  <p className="text-xs text-slate-500">Awaiting review</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Audit Entries</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">{auditChain.length}</p>
                  <p className="text-xs text-slate-500">SHA-256 hash-chained</p>
                </div>
              </section>

              <div className="grid gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => navigate({ group: 'p1', id: 'ops' })}
                  className="rounded-md border border-slate-200 p-5 text-start hover:bg-slate-50 space-y-1"
                >
                  <p className="text-sm font-semibold text-slate-900">AI &amp; Operations</p>
                  <p className="text-xs text-slate-600">
                    Swappable AI adapters, PII redaction, k6 SLO checker &amp; observability assets.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ group: 'p1', id: 'analytics' })}
                  className="rounded-md border border-slate-200 p-5 text-start hover:bg-slate-50 space-y-1"
                >
                  <p className="text-sm font-semibold text-slate-900">Analytics &amp; History</p>
                  <p className="text-xs text-slate-600">
                    Cohort stats, CTT item difficulty/discrimination, and policy-aware student history.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ group: 'p1', id: 'audit' })}
                  className="rounded-md border border-slate-200 p-5 text-start hover:bg-slate-50 space-y-1"
                >
                  <p className="text-sm font-semibold text-slate-900">Verify Audit Chain</p>
                  <p className="text-xs text-slate-600">Inspect SHA-256 chain integrity and test tamper detection.</p>
                </button>
              </div>
            </div>
          )}

          {view.group === 'p1' && view.id === 'questions' && (
            <QuestionBankView
              questions={questions}
              canWrite={canWriteQuestions}
              onUpdateQuestions={(next, action, entityId, summary) => {
                setQuestions(next);
                recordAudit(action, 'question', entityId, summary);
              }}
            />
          )}

          {view.group === 'p1' && view.id === 'exams' && (
            <ExamBuilderView
              exams={exams}
              questions={questions}
              classes={classes}
              students={students}
              assignments={assignments}
              exposures={SEED_EXPOSURES}
              personalLinks={personalLinks}
              calendar={calendar}
              locale={locale}
              canManage={canManageExams}
              onUpdateExams={(next, action, entityId, summary) => {
                setExams(next);
                recordAudit(action, 'exam', entityId, summary);
              }}
              onUpdateAssignments={(next, action, entityId, summary) => {
                setAssignments(next);
                recordAudit(action, 'exam_assignment', entityId, summary);
              }}
              onUpdateLinks={(next, action, entityId, summary) => {
                setPersonalLinks(next);
                recordAudit(action, 'personal_link', entityId, summary);
              }}
            />
          )}

          {view.group === 'p1' && view.id === 'runner' && (
            <ExamRunnerView
              exams={exams}
              questions={questions}
              locale={locale}
              onRecordAudit={(action, entityId, summary) => recordAudit(action, 'attempt', entityId, summary)}
            />
          )}

          {view.group === 'p1' && view.id === 'integrity' && (
            <IntegrityAndGradingView
              cases={integrityCases}
              submissions={SEED_SIMILARITY_SUBMISSIONS}
              gradingQueue={gradingQueue}
              reviewerEmail={session.email}
              canDecideIntegrity={checkAuthorization(actor, 'integrity:decide').allowed}
              canGrade={checkAuthorization(actor, 'grading:score').allowed}
              locale={locale}
              onUpdateCases={(next, action, entityId, summary) => {
                setIntegrityCases(next);
                recordAudit(action, 'integrity_case', entityId, summary);
              }}
              onUpdateGradingQueue={(next, action, entityId, summary) => {
                setGradingQueue(next);
                recordAudit(action, 'grading_score', entityId, summary);
              }}
            />
          )}

          {view.group === 'p1' && view.id === 'analytics' && (
            <AnalyticsView
              students={students}
              classes={classes}
              calendar={calendar}
              locale={locale}
            />
          )}

          {view.group === 'p1' && view.id === 'ops' && (
            <AiAndOpsView
              reviewerEmail={session.email}
              locale={locale}
              onRecordAudit={(action, entityId, summary) =>
                recordAudit(action, 'ai_agent', entityId, summary)
              }
            />
          )}

          {view.group === 'p1' && view.id === 'students' && (
            <StudentsView
              students={students}
              classes={classes}
              calendar={calendar}
              locale={locale}
              canWrite={canWriteStudents}
              canMerge={canMergeStudents}
              onUpdateStudents={(next, action, entityId, summary) => {
                setStudents(next);
                recordAudit(action, 'student', entityId, summary);
              }}
            />
          )}

          {view.group === 'p1' && view.id === 'classes' && (
            <ClassesView
              classes={classes}
              students={students}
              requests={requests}
              calendar={calendar}
              locale={locale}
              canManage={canManageClasses}
              onCreateClass={(cls) => {
                setClasses((prev) => [cls, ...prev]);
                recordAudit('class.created', 'class', cls.id, `Created class ${cls.name} (${cls.joinCode}).`);
              }}
              onDecideRequest={(reqId, decision) => {
                const req = requests.find((r) => r.id === reqId);
                setRequests((prev) => prev.map((r) => (r.id === reqId ? { ...r, status: decision } : r)));
                if (decision === 'approved' && req) {
                  setStudents((prev) =>
                    prev.map((s) =>
                      s.id === req.studentId
                        ? { ...s, classIds: Array.from(new Set([...s.classIds, req.classId])) }
                        : s,
                    ),
                  );
                }
                recordAudit(`class_request.${decision}`, 'class_join_request', reqId, `${decision} request for ${req?.studentName ?? reqId}.`);
              }}
              onToggleArchive={(classId) => {
                setClasses((prev) => prev.map((c) => (c.id === classId ? { ...c, archived: !c.archived } : c)));
                recordAudit('class.archive_toggled', 'class', classId, `Toggled archive state on class ${classId}.`);
              }}
            />
          )}

          {view.group === 'p1' && (view.id === 'rbac' || view.id === 'audit') && (
            <RbacAndAuditView
              mode={view.id}
              auditChain={auditChain}
              activeRole={session.role}
              calendar={calendar}
              locale={locale}
              onSimulateTamper={() => {
                setAuditChain((prev) =>
                  prev.map((entry, idx) =>
                    idx === 0 ? { ...entry, summary: `${entry.summary} [TAMPERED]` } : entry,
                  ),
                );
              }}
            />
          )}

          {view.group === 'p0' && view.id === 'overview' && (
            <OverviewSection
              locale={locale}
              copy={copy}
              onNavigate={(id) => navigate({ group: 'p0', id })}
            />
          )}
          {view.group === 'p0' && view.id === 'architecture' && <ArchitectureSection />}
          {view.group === 'p0' && view.id === 'erd' && <ErdAndApiSection mode="erd" copy={copy} />}
          {view.group === 'p0' && view.id === 'api' && <ErdAndApiSection mode="api" copy={copy} />}
          {view.group === 'p0' && view.id === 'risk' && <RiskLabSection locale={locale} />}
          {view.group === 'p0' && view.id === 'repetition' && <RepetitionLabSection />}
          {view.group === 'p0' && view.id === 'performance' && <PerformanceSection copy={copy} />}
          {view.group === 'p0' && view.id === 'security' && <SecurityAndToolingSection mode="security" />}
          {view.group === 'p0' && view.id === 'tooling' && <SecurityAndToolingSection mode="tooling" />}

          <footer className="mt-16 border-t border-slate-200 pt-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>All planned phases (0–7) delivered.</span>
            <span className="font-mono tabular-nums">Phase 7 / 7</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
