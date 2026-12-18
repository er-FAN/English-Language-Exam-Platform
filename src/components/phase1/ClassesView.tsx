import { useState, type FormEvent } from 'react';
import { Check, Copy, Plus, X } from 'lucide-react';
import {
  formatDisplayDate,
  generateJoinCode,
  type CefrLevel,
  type ClassRecord,
  type JoinRequestRecord,
  type StudentRecord,
} from '../../domain/studentsClasses';

interface ClassesViewProps {
  readonly classes: readonly ClassRecord[];
  readonly students: readonly StudentRecord[];
  readonly requests: readonly JoinRequestRecord[];
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
  readonly canManage: boolean;
  readonly onCreateClass: (cls: ClassRecord) => void;
  readonly onDecideRequest: (reqId: string, decision: 'approved' | 'rejected') => void;
  readonly onToggleArchive: (classId: string) => void;
}

export function ClassesView({
  classes,
  students,
  requests,
  calendar,
  locale,
  canManage,
  onCreateClass,
  onDecideRequest,
  onToggleArchive,
}: ClassesViewProps) {
  const [name, setName] = useState('');
  const [cefr, setCefr] = useState<CefrLevel>('B2');
  const [autoApprove, setAutoApprove] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    const code = generateJoinCode(name.slice(0, 4), Date.now());
    onCreateClass({
      id: `cls-${Date.now().toString(36)}`,
      name: name.trim(),
      joinCode: code,
      cefrTarget: cefr,
      autoApprove,
      archived: false,
      createdAtIso: new Date().toISOString(),
    });
    setName('');
    setShowCreate(false);
  };

  const handleCopyCode = async (cls: ClassRecord) => {
    try {
      await navigator.clipboard.writeText(cls.joinCode);
    } catch {
      // Clipboard may be restricted in headless contexts.
    }
    setCopiedId(cls.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {locale === 'fa' ? 'کلاس‌ها و درخواست‌های عضویت' : 'Classes & Membership Requests'}
          </h1>
          <p className="text-sm text-slate-600">
            Manage cohorts, join codes, auto-approve policy, and student join requests.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            <Plus className="h-3.5 w-3.5" />
            New Class
          </button>
        )}
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-4 items-end">
          <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
            Class Name
            <input
              required
              placeholder="e.g., TOEFL Speaking Prep"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            CEFR Target
            <select
              value={cefr}
              onChange={(e) => setCefr(e.target.value as CefrLevel)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              {(['A2', 'B1', 'B2', 'C1'] as const).map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </label>
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="h-4 w-4 accent-blue-700"
              />
              Auto-approve
            </label>
            <button type="submit" className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              Create
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
            <tr>
              <th className="px-4 py-2.5 text-start">Class</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Join Code</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">CEFR</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Members</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Policy</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Created</th>
              <th className="px-4 py-2.5 text-end whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {classes.map((cls) => {
              const memberCount = students.filter(
                (s) => s.status !== 'merged' && s.classIds.includes(cls.id),
              ).length;
              return (
                <tr key={cls.id} className={cls.archived ? 'bg-slate-50/70 text-slate-400' : ''}>
                  <td className="px-4 py-3 font-medium text-slate-900">{cls.name}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(cls)}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-blue-800 hover:underline"
                    >
                      {cls.joinCode}
                      {copiedId === cls.id ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{cls.cefrTarget}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">{memberCount}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {cls.autoApprove ? 'Auto-approve' : 'Admin approval'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                    {formatDisplayDate(cls.createdAtIso, calendar, locale)}
                  </td>
                  <td className="px-4 py-3 text-end whitespace-nowrap">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => onToggleArchive(cls.id)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {cls.archived ? 'Restore' : 'Archive'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Pending Membership Requests ({pendingRequests.length})
          </h2>
        </div>
        {pendingRequests.length === 0 ? (
          <p className="rounded-md border border-slate-200 p-6 text-sm text-slate-500">
            No pending class join requests.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
            {pendingRequests.map((req) => {
              const cls = classes.find((c) => c.id === req.classId);
              return (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-slate-900">
                      {req.studentName}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        → {cls?.name ?? req.classId}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {req.studentEmail} · {formatDisplayDate(req.requestedAtIso, calendar, locale)}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDecideRequest(req.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideRequest(req.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
