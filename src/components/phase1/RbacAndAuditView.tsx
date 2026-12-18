import { useState } from 'react';
import {
  ALL_PERMISSIONS,
  ALL_ROLES,
  checkAuthorization,
  type Permission,
  type RoleCode,
} from '../../domain/authRbac';
import {
  verifyAuditChain,
  type AuditEntry,
  type AuditVerificationResult,
} from '../../domain/auditChain';
import { formatDisplayDate } from '../../domain/studentsClasses';

interface RbacAndAuditViewProps {
  readonly mode: 'rbac' | 'audit';
  readonly auditChain: readonly AuditEntry[];
  readonly activeRole: RoleCode;
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
  readonly onSimulateTamper: () => void;
}

export function RbacAndAuditView({
  mode,
  auditChain,
  activeRole,
  calendar,
  locale,
  onSimulateTamper,
}: RbacAndAuditViewProps) {
  const [testRole, setTestRole] = useState<RoleCode>(activeRole);
  const [testPerm, setTestPerm] = useState<Permission>('students:merge');
  const [testMfa, setTestMfa] = useState(true);
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);

  const liveVerdict = checkAuthorization(
    { userId: 'probe', role: testRole, mfaVerified: testMfa },
    testPerm,
  );

  const handleVerify = async () => {
    const result = await verifyAuditChain(auditChain);
    setVerification(result);
  };

  if (mode === 'rbac') {
    return (
      <div className="space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            RBAC Permission Matrix &amp; 2FA Guard
          </h1>
          <p className="text-sm text-slate-600">
            Driven directly by <code>src/domain/authRbac.ts</code>. Every staff role requires 2FA
            step-up before any admin action executes.
          </p>
        </div>

        <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4 items-center">
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Role
            <select
              value={testRole}
              onChange={(e) => setTestRole(e.target.value as RoleCode)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Permission
            <select
              value={testPerm}
              onChange={(e) => setTestPerm(e.target.value as Permission)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            >
              {ALL_PERMISSIONS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-4">
            <input
              type="checkbox"
              checked={testMfa}
              onChange={(e) => setTestMfa(e.target.checked)}
              className="h-4 w-4 accent-blue-700"
            />
            2FA verified
          </label>
          <div className="pt-2 sm:pt-4 text-xs font-semibold">
            Verdict:{' '}
            <span className={liveVerdict.allowed ? 'text-emerald-700' : 'text-red-700'}>
              {liveVerdict.allowed ? 'ALLOWED' : `DENIED (${liveVerdict.reason})`}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 text-start whitespace-nowrap">Permission</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="px-3 py-2.5 text-center font-mono whitespace-nowrap">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ALL_PERMISSIONS.map((perm) => (
                <tr key={perm}>
                  <td className="px-3 py-2 font-mono text-slate-900 whitespace-nowrap">{perm}</td>
                  {ALL_ROLES.map((role) => {
                    const ok = checkAuthorization({ userId: 'x', role, mfaVerified: true }, perm).allowed;
                    return (
                      <td key={role} className="px-3 py-2 text-center font-medium">
                        {ok ? (
                          <span className="text-emerald-700">Allow</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Append-Only Hash-Chained Audit Log
          </h1>
          <p className="text-sm text-slate-600">
            Every mutation binds <code>prevHash</code> to SHA-256 of the canonical entry payload.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSimulateTamper}
            className="whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            Simulate Tamper
          </button>
          <button
            type="button"
            onClick={() => void handleVerify()}
            className="whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            Verify Hash Chain
          </button>
        </div>
      </div>

      {verification && (
        <div
          role="status"
          className={`rounded-md border px-4 py-3 text-xs font-medium ${
            verification.valid
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          {verification.message}
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Seq</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Action</th>
              <th className="px-3 py-2.5 text-start">Summary</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Actor / Role</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Entry SHA-256</th>
              <th className="px-3 py-2.5 text-start whitespace-nowrap">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {[...auditChain].reverse().map((entry) => (
              <tr key={entry.seq} className={verification?.brokenAtSeq === entry.seq ? 'bg-red-50' : ''}>
                <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600">#{entry.seq}</td>
                <td className="px-3 py-2.5 font-mono font-medium text-blue-800 whitespace-nowrap">
                  {entry.action}
                </td>
                <td className="px-3 py-2.5 text-slate-700">{entry.summary}</td>
                <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                  {entry.actorRole}
                </td>
                <td dir="ltr" className="px-3 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  {entry.entryHash.slice(0, 14)}…
                </td>
                <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap tabular-nums">
                  {formatDisplayDate(entry.createdAtIso, calendar, locale)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
