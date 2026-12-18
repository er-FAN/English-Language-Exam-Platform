import { useState } from 'react';
import { Copy, KeyRound, ShieldAlert, Trash2 } from 'lucide-react';
import type { ExamDefinition } from '../../domain/examBuilder';
import {
  issuePersonalLink,
  revokePersonalLink,
  verifyPersonalLink,
  type PersonalExamLinkRecord,
  type VerifyLinkResult,
} from '../../domain/personalLinks';
import { formatDisplayDate, type StudentRecord } from '../../domain/studentsClasses';

interface PersonalLinksPanelProps {
  readonly exam: ExamDefinition;
  readonly students: readonly StudentRecord[];
  readonly links: readonly PersonalExamLinkRecord[];
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
  readonly canManage: boolean;
  readonly onUpdateLinks: (
    next: PersonalExamLinkRecord[],
    action: string,
    entityId: string,
    summary: string,
  ) => void;
}

export function PersonalLinksPanel({
  exam,
  students,
  links,
  calendar,
  locale,
  canManage,
  onUpdateLinks,
}: PersonalLinksPanelProps) {
  const activeStudents = students.filter((s) => s.status === 'active');
  const [selectedStudentId, setSelectedStudentId] = useState(activeStudents[0]?.id ?? '');
  const [validHours, setValidHours] = useState(48);
  const [singleDevice, setSingleDevice] = useState(true);
  const [pinChallenge, setPinChallenge] = useState('');
  const [issueError, setIssueError] = useState('');
  const [oneTimeToken, setOneTimeToken] = useState<{ studentName: string; rawToken: string; hint: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Verification tester state
  const [verifyTokenInput, setVerifyTokenInput] = useState('');
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [verifyDeviceId, setVerifyDeviceId] = useState('laptop-chrome-A');
  const [verifyResult, setVerifyResult] = useState<VerifyLinkResult | null>(null);

  const examLinks = links.filter((l) => l.examId === exam.id);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueError('');
    const student = activeStudents.find((s) => s.id === selectedStudentId);
    if (!student) {
      setIssueError('Select an active student.');
      return;
    }
    try {
      const now = new Date();
      const expires = new Date(now.getTime() + validHours * 60 * 60 * 1000);
      const id = `lnk-${Date.now().toString(36)}`;
      const issued = await issuePersonalLink({
        id,
        examId: exam.id,
        studentId: student.id,
        studentName: student.fullName,
        validFromIso: new Date(now.getTime() - 60_000).toISOString(),
        expiresAtIso: expires.toISOString(),
        singleDeviceBinding: singleDevice,
        pinChallenge,
        nowIso: now.toISOString(),
      });
      setOneTimeToken({
        studentName: student.fullName,
        rawToken: issued.rawToken,
        hint: issued.record.tokenHint,
      });
      setVerifyTokenInput(issued.rawToken);
      setCopied(false);
      setPinChallenge('');
      onUpdateLinks(
        [issued.record, ...links],
        'personal_link.issued',
        id,
        `Issued 256-bit personal link (${issued.record.tokenHint}) for ${student.fullName}. SHA-256 hash stored only.`,
      );
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Could not issue personal link.');
    }
  };

  const handleRevoke = (link: PersonalExamLinkRecord) => {
    const updated = links.map((l) =>
      l.id === link.id ? revokePersonalLink(l, 'Manual admin revocation') : l,
    );
    onUpdateLinks(
      updated,
      'personal_link.revoked',
      link.id,
      `Revoked personal link (${link.tokenHint}) for ${link.studentName}.`,
    );
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await verifyPersonalLink(links, verifyTokenInput, {
      deviceId: verifyDeviceId,
      pinAttempt: verifyPinInput,
      nowIso: new Date().toISOString(),
    });
    setVerifyResult(res);
    if (res.updatedRecord) {
      const updated = links.map((l) => (l.id === res.updatedRecord!.id ? res.updatedRecord! : l));
      const action =
        res.code === 'DEVICE_MISMATCH_ALERT'
          ? 'personal_link.multi_device_alert'
          : res.code === 'LOCKED'
            ? 'personal_link.locked'
            : res.allowed
              ? 'personal_link.verified'
              : 'personal_link.rejected';
      onUpdateLinks(updated, action, res.updatedRecord.id, `${res.code}: ${res.message}`);
    }
  };

  const handleCopyToken = async () => {
    if (!oneTimeToken) return;
    try {
      await navigator.clipboard.writeText(oneTimeToken.rawToken);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleIssue(e)}
          className="space-y-4 rounded-md border border-slate-200 bg-white p-5 lg:col-span-6"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">Issue Personal Exam Link</h3>
          </div>
          <p className="text-xs text-slate-600">
            Generates a 256-bit random token via Web Crypto CSPRNG. Only the SHA-256 hash is stored;
            the raw token is displayed once below.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Student</span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Validity window (hours)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={validHours}
                onChange={(e) => setValidHours(Math.max(1, Number(e.target.value) || 24))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">Optional PIN / birth year (4–6 digits)</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 2001"
                value={pinChallenge}
                onChange={(e) => setPinChallenge(e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
              />
            </label>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={singleDevice}
                  onChange={(e) => setSingleDevice(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 shrink-0"
                />
                <span className="whitespace-nowrap">Single-device binding</span>
              </label>
            </div>
          </div>

          {issueError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {issueError}
            </p>
          )}

          <button
            type="submit"
            disabled={!canManage}
            className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Generate Personal Link
          </button>
        </form>

        <form
          onSubmit={(e) => void handleVerify(e)}
          className="space-y-4 rounded-md border border-slate-200 bg-slate-50/60 p-5 lg:col-span-6"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">Link Verification &amp; Device Check</h3>
          </div>
          <p className="text-xs text-slate-600">
            Test token lookup against SHA-256 digests, PIN lockout (5 fails / 15m), revocation, and
            second-device alerts. Device binding is heuristic (browser hint, not hardware ID).
          </p>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">Raw token</span>
            <input
              type="text"
              dir="ltr"
              value={verifyTokenInput}
              onChange={(e) => setVerifyTokenInput(e.target.value)}
              placeholder="Paste raw token from issuance banner"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-12">
            <label className="space-y-1 text-xs sm:col-span-7">
              <span className="font-medium text-slate-700">Device profile</span>
              <select
                value={verifyDeviceId}
                onChange={(e) => setVerifyDeviceId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
              >
                <option value="laptop-chrome-A">laptop-chrome-A</option>
                <option value="phone-safari-B">phone-safari-B (2nd)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs sm:col-span-5">
              <span className="font-medium text-slate-700">PIN / birth year</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={verifyPinInput}
                onChange={(e) => setVerifyPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="If required"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono tabular-nums text-slate-900"
              />
            </label>
          </div>

          <button
            type="submit"
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100"
          >
            Verify Link Token
          </button>

          {verifyResult && (
            <div
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                verifyResult.allowed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="font-mono font-semibold" dir="ltr">
                {verifyResult.code}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{verifyResult.message}</span>
            </div>
          )}
        </form>
      </div>

      {oneTimeToken && (
        <div
          role="region"
          aria-label="One-time personal link token"
          className="rounded-md border border-amber-300 bg-amber-50 p-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-amber-950">
              One-time token for {oneTimeToken.studentName} ({oneTimeToken.hint}) — copy now, it is not stored in plaintext.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy Token'}
              </button>
              <button
                type="button"
                onClick={() => setOneTimeToken(null)}
                className="whitespace-nowrap rounded-md px-2 py-1 text-xs text-amber-900 hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
          <p className="break-all rounded border border-amber-200 bg-white px-3 py-2 font-mono text-xs text-slate-900" dir="ltr">
            https://exam.lexicon.edu/l/{oneTimeToken.rawToken}
          </p>
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full min-w-[720px] border-collapse text-start text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2.5 text-start font-medium">Student</th>
              <th className="px-4 py-2.5 text-start font-medium">SHA-256 Digest (prefix)</th>
              <th className="px-4 py-2.5 text-start font-medium">Expires</th>
              <th className="px-4 py-2.5 text-start font-medium">Policy</th>
              <th className="px-4 py-2.5 text-start font-medium">Status</th>
              <th className="px-4 py-2.5 text-end font-medium">Alerts / Fails</th>
              <th className="px-4 py-2.5 text-end font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {examLinks.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No personal exam links issued for this exam yet. Generate one above to test hash-only storage and verification.
                </td>
              </tr>
            ) : (
              examLinks.map((link) => {
                const isLocked = link.lockedUntilIso && Date.parse(link.lockedUntilIso) > Date.now();
                return (
                  <tr key={link.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{link.studentName}</td>
                    <td className="px-4 py-3 font-mono text-slate-600" dir="ltr">
                      {link.tokenHint} · {link.tokenHash.slice(0, 12)}…
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {formatDisplayDate(link.expiresAtIso, calendar, locale)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {link.singleDeviceBinding ? '1-device' : 'multi-device'}
                      <span className="mx-1" aria-hidden="true">·</span>
                      {link.requirePin ? 'PIN required' : 'no PIN'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {isLocked ? 'Locked (15m)' : link.status === 'active' ? 'Active' : link.status === 'revoked' ? 'Revoked' : 'Expired'}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums text-slate-700" dir="ltr">
                      {link.multiDeviceAlerts} / {link.failedAttempts}
                    </td>
                    <td className="px-4 py-3 text-end">
                      {link.status === 'active' ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={() => handleRevoke(link)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Revoke
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
