import { useMemo, useState, type FormEvent } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import {
  exportStudentsToCsv,
  findDuplicateStudents,
  formatDisplayDate,
  mergeStudentRecords,
  parseStudentsCsv,
  type ClassRecord,
  type StudentRecord,
  type StudentStatus,
} from '../../domain/studentsClasses';

interface StudentsViewProps {
  readonly students: readonly StudentRecord[];
  readonly classes: readonly ClassRecord[];
  readonly calendar: 'gregorian' | 'jalali';
  readonly locale: 'en' | 'fa';
  readonly canWrite: boolean;
  readonly canMerge: boolean;
  readonly onUpdateStudents: (next: StudentRecord[], action: string, entityId: string, summary: string) => void;
}

export function StudentsView({
  students,
  classes,
  calendar,
  locale,
  canWrite,
  canMerge,
  onUpdateStudents,
}: StudentsViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? '');
  const [csvText, setCsvText] = useState(
    'fullName,email,phone,notes\nNima Farhadi,nima@example.edu,+989125556677,Evening B2\nK. Rahimi,kian@example.edu,+989126667788,Scholarship',
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const duplicates = useMemo(() => findDuplicateStudents(students), [students]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });
  }, [students, query, statusFilter]);

  const classNameMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c.name])),
    [classes],
  );

  const handleAddStudent = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (!email.includes('@') && phone.trim().length < 7) {
      setFormError('Provide a valid email address or phone number.');
      return;
    }
    const id = `st-${Date.now().toString(36)}`;
    const nextStudent: StudentRecord = {
      id,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      status: 'active',
      classIds: selectedClassId ? [selectedClassId] : [],
      notes: notes.trim(),
      createdAtIso: new Date().toISOString(),
    };
    onUpdateStudents([nextStudent, ...students], 'student.created', id, `Created student ${nextStudent.fullName}`);
    setFullName('');
    setEmail('');
    setPhone('');
    setNotes('');
    setShowAdd(false);
  };

  const handleToggleStatus = (student: StudentRecord) => {
    if (student.status === 'merged') return;
    const nextStatus: StudentStatus = student.status === 'active' ? 'inactive' : 'active';
    const next = students.map((s) => (s.id === student.id ? { ...s, status: nextStatus } : s));
    onUpdateStudents(
      next,
      'student.status_changed',
      student.id,
      `Set ${student.fullName} to ${nextStatus}`,
    );
  };

  const handleMergePair = (primaryId: string, duplicateId: string) => {
    const next = mergeStudentRecords(students, primaryId, duplicateId);
    onUpdateStudents(
      next,
      'student.merged',
      primaryId,
      `Merged duplicate ${duplicateId} into ${primaryId}`,
    );
  };

  const handleImportCsv = () => {
    const parsed = parseStudentsCsv(csvText);
    if (parsed.errors.length > 0 && parsed.validRows.length === 0) {
      setImportNotice(parsed.errors.join(' '));
      return;
    }
    const imported: StudentRecord[] = parsed.validRows.map((row, idx) => ({
      id: `st-imp-${Date.now().toString(36)}-${idx}`,
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      status: 'active',
      classIds: selectedClassId ? [selectedClassId] : [],
      notes: row.notes,
      createdAtIso: new Date().toISOString(),
    }));
    onUpdateStudents(
      [...imported, ...students],
      'student.bulk_imported',
      `batch-${imported.length}`,
      `Imported ${imported.length} students via CSV (${parsed.errors.length} skipped)`,
    );
    setImportNotice(
      `Imported ${imported.length} student(s).${parsed.errors.length ? ` Skipped: ${parsed.errors.join(' ')}` : ''}`,
    );
    setShowImport(false);
  };

  const handleExportCsv = () => {
    const csv = exportStudentsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'students-export.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {locale === 'fa' ? 'مدیریت دانش‌آموزان' : 'Student Management'}
          </h1>
          <p className="text-sm text-slate-600">
            CRUD, bulk CSV import/export (formula-injection safe), duplicate detection &amp; merge.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShowImport((v) => !v);
                  setShowAdd(false);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Import CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAdd((v) => !v);
                  setShowImport(false);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Student
              </button>
            </>
          )}
        </div>
      </div>

      {importNotice && (
        <div role="status" className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {importNotice}
        </div>
      )}

      {duplicates.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">
            {duplicates.length} duplicate account group(s) detected
          </p>
          {duplicates.map((dup) => (
            <div key={`${dup.reason}-${dup.value}`} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>
                Shared {dup.reason}: <strong className="font-mono">{dup.value}</strong> ({dup.studentIds.join(', ')})
              </span>
              {canMerge && (
                <button
                  type="button"
                  onClick={() => handleMergePair(dup.studentIds[0], dup.studentIds[1])}
                  className="whitespace-nowrap rounded border border-amber-700 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  Merge into {dup.studentIds[0]}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAddStudent} className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {formError && <p className="sm:col-span-2 lg:col-span-3 text-xs text-red-700">{formError}</p>}
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Full Name
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Phone
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700">
            Initial Class
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              {classes.filter((c) => !c.archived).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-2 lg:col-span-1">
            Notes
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              Save Student
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      {showImport && (
        <div className="rounded-md border border-slate-200 bg-slate-50/60 p-4 space-y-3">
          <p className="text-xs font-medium text-slate-700">Paste CSV rows (`fullName,email,phone,notes`):</p>
          <textarea
            dir="ltr"
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded border border-slate-300 bg-white p-2.5 font-mono text-xs"
          />
          <div className="flex gap-2">
            <button type="button" onClick={handleImportCsv} className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800">
              Validate &amp; Import
            </button>
            <button type="button" onClick={() => setShowImport(false)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
              Close
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
          {(['all', 'active', 'inactive', 'merged'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-3 py-1 text-xs font-medium capitalize ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email, phone..."
          aria-label="Search students"
          className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        />
      </div>

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
            <tr>
              <th className="px-4 py-2.5 text-start">Student</th>
              <th className="px-4 py-2.5 text-start">Contact</th>
              <th className="px-4 py-2.5 text-start">Classes</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Joined</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Status</th>
              <th className="px-4 py-2.5 text-end whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((s) => (
              <tr key={s.id} className={s.status === 'merged' ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{s.fullName}</p>
                  {s.notes && <p className="text-[11px] text-slate-500">{s.notes}</p>}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600" dir="ltr">
                  <div>{s.email || '—'}</div>
                  <div className="text-[11px] text-slate-500">{s.phone || '—'}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {s.classIds.length === 0
                    ? '—'
                    : s.classIds.map((cid) => classNameMap.get(cid) ?? cid).join(' · ')}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                  {formatDisplayDate(s.createdAtIso, calendar, locale)}
                </td>
                <td className="px-4 py-3 text-xs font-medium capitalize whitespace-nowrap">
                  <span
                    className={
                      s.status === 'active'
                        ? 'text-emerald-700'
                        : s.status === 'inactive'
                          ? 'text-amber-700'
                          : 'text-slate-400'
                    }
                  >
                    {s.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-end whitespace-nowrap">
                  {canWrite && s.status !== 'merged' && (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(s)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {s.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                  No students match your current search or filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
