import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { generateTotp, verifyTotp } from '../../domain/totp';
import {
  isAccountLocked,
  recordFailedLogin,
  type LockoutState,
  type RoleCode,
} from '../../domain/authRbac';
import { SANDBOX_TOTP_SECRET } from '../../data/phase1Seed';

interface AdminLoginGateProps {
  readonly locale: 'en' | 'fa';
  readonly onAuthenticated: (email: string, role: RoleCode) => void;
  readonly onToggleLocale: () => void;
}

export function AdminLoginGate({
  locale,
  onAuthenticated,
  onToggleLocale,
}: AdminLoginGateProps) {
  const isFa = locale === 'fa';
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [email, setEmail] = useState('admin@lexicon.edu');
  const [password, setPassword] = useState('demo-admin-pass');
  const [role, setRole] = useState<RoleCode>('super_admin');
  const [totpInput, setTotpInput] = useState('');
  const [liveCode, setLiveCode] = useState('------');
  const [error, setError] = useState<string | null>(null);
  const [lockout, setLockout] = useState<LockoutState>({ failedCount: 0, lockedUntilMs: null });
  const [secondsLeft, setSecondsLeft] = useState(30);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const now = Date.now();
      const code = await generateTotp(SANDBOX_TOTP_SECRET, now);
      if (active) {
        setLiveCode(code);
        setSecondsLeft(30 - (Math.floor(now / 1000) % 30));
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleCredentials = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isAccountLocked(lockout, Date.now())) {
      setError(isFa ? 'حساب موقتاً قفل شده است.' : 'Account is temporarily locked due to failed attempts.');
      return;
    }
    if (!email.includes('@') || password.trim().length < 6) {
      setError(isFa ? 'ایمیل معتبر و رمز عبور حداقل ۶ کاراکتر لازم است.' : 'Enter a valid email and password (min 6 characters).');
      return;
    }
    setStep('mfa');
  };

  const handleVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const now = Date.now();
    if (isAccountLocked(lockout, now)) {
      setError('Account locked for 15 minutes after 5 failed 2FA attempts.');
      return;
    }
    const ok = await verifyTotp(SANDBOX_TOTP_SECRET, totpInput, now);
    if (!ok) {
      const nextLock = recordFailedLogin(lockout, now);
      setLockout(nextLock);
      setError(
        `Invalid 6-digit TOTP code (${nextLock.failedCount}/5 failed attempts before lockout).`,
      );
      return;
    }
    onAuthenticated(email.trim().toLowerCase(), role);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
        <span className="text-sm font-semibold tracking-tight text-slate-900">
          {isFa ? 'لکسیکون اسس' : 'Lexicon Assess'}
        </span>
        <button
          type="button"
          onClick={onToggleLocale}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {isFa ? 'English (LTR)' : 'فارسی (RTL)'}
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-md border border-slate-200 bg-white p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-blue-700">
              {step === 'credentials' ? <Lock className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              <span className="text-xs font-medium">
                {step === 'credentials'
                  ? isFa
                    ? 'ورود کارکنان (زیر‌دامنه مدیریت)'
                    : 'Staff Authentication · Admin Subdomain'
                  : isFa
                    ? 'تأیید دومرحله‌ای اجباری (TOTP)'
                    : 'Mandatory 2FA Step-Up (RFC 6238 TOTP)'}
              </span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900">
              {step === 'credentials'
                ? isFa
                  ? 'ورود به پنل مدیریت'
                  : 'Sign in to Admin Shell'
                : isFa
                  ? 'کد ۶ رقمی احراز هویت را وارد کنید'
                  : 'Enter 6-digit authenticator code'}
            </h1>
            <p className="text-xs text-slate-600">
              {step === 'credentials'
                ? 'Interactive local sandbox simulating the Fastify admin-api RBAC + mandatory 2FA flow.'
                : 'Production enforces Argon2id + encrypted TOTP/Passkey secrets stored server-side.'}
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleCredentials} className="space-y-4">
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                {isFa ? 'ایمیل سازمانی' : 'Staff Email'}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                {isFa ? 'رمز عبور' : 'Password'}
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                {isFa ? 'نقش شبیه‌سازی‌شده (RBAC)' : 'Sandbox Role (RBAC Preview)'}
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as RoleCode)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                >
                  <option value="super_admin">super_admin (Full access + Audit verify)</option>
                  <option value="admin">admin (Students, classes, exams)</option>
                  <option value="grader">grader (Read students, grading)</option>
                  <option value="proctor">proctor (Read students, integrity)</option>
                  <option value="author">author (Question authoring)</option>
                </select>
              </label>

              <button
                type="submit"
                className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800"
              >
                {isFa ? 'ادامه به تأیید دومرحله‌ای' : 'Continue to 2FA Verification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    Sandbox Authenticator Code ({secondsLeft}s)
                  </p>
                  <p dir="ltr" className="font-mono text-lg font-semibold tracking-widest tabular-nums text-slate-900">
                    {liveCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTotpInput(liveCode)}
                  className="whitespace-nowrap rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Fill Code
                </button>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                {isFa ? 'کد ۶ رقمی' : '6-Digit TOTP Code'}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  dir="ltr"
                  value={totpInput}
                  onChange={(e) => setTotpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-center text-lg tracking-widest text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials');
                    setError(null);
                  }}
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {isFa ? 'بازگشت' : 'Back'}
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  {isFa ? 'تأیید و ورود' : 'Verify & Enter'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
