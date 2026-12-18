/**
 * Pure student & class management logic: CSV parsing, duplicate detection & merge,
 * seeded class join-code generation, membership request state transitions, and Jalali date display.
 */

import { createSeededRng } from './repetition';

export type StudentStatus = 'active' | 'inactive' | 'merged';
export type CefrLevel = 'A2' | 'B1' | 'B2' | 'C1';
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected';

export interface StudentRecord {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly status: StudentStatus;
  readonly classIds: readonly string[];
  readonly notes: string;
  readonly createdAtIso: string;
  readonly mergedIntoId?: string;
}

export interface ClassRecord {
  readonly id: string;
  readonly name: string;
  readonly joinCode: string;
  readonly cefrTarget: CefrLevel;
  readonly autoApprove: boolean;
  readonly archived: boolean;
  readonly createdAtIso: string;
}

export interface JoinRequestRecord {
  readonly id: string;
  readonly classId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentEmail: string;
  readonly status: JoinRequestStatus;
  readonly requestedAtIso: string;
}

export interface DuplicateGroup {
  readonly reason: 'email' | 'phone';
  readonly value: string;
  readonly studentIds: readonly string[];
}

export interface CsvImportResult {
  readonly validRows: readonly { fullName: string; email: string; phone: string; notes: string }[];
  readonly errors: readonly string[];
}

const JOIN_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a readable, collision-resistant class join code using an injected seed. */
export function generateJoinCode(prefix: string, seed: number, length: number = 5): string {
  const rng = createSeededRng(seed);
  const safePrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'CLS';
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(rng() * JOIN_CODE_CHARS.length);
    suffix += JOIN_CODE_CHARS[idx];
  }
  return `${safePrefix}-${suffix}`;
}

/** Parse simple CSV text (`fullName,email,phone,notes`) with explicit per-line validation errors. */
export function parseStudentsCsv(csvText: string): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const validRows: { fullName: string; email: string; phone: string; notes: string }[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    const parts = line.split(',').map((p) => p.trim());
    if (index === 0 && parts[0]?.toLowerCase() === 'fullname') return;

    const [fullName = '', email = '', phone = '', notes = ''] = parts;
    if (fullName.length < 2) {
      errors.push(`Line ${index + 1}: full name is required.`);
      return;
    }
    if (!email.includes('@') && phone.length < 7) {
      errors.push(`Line ${index + 1}: provide a valid email or phone number.`);
      return;
    }
    validRows.push({
      fullName,
      email: email.toLowerCase(),
      phone,
      notes,
    });
  });

  return { validRows, errors };
}

/** Detect duplicate active/inactive student accounts sharing normalized email or phone. */
export function findDuplicateStudents(students: readonly StudentRecord[]): DuplicateGroup[] {
  const byEmail = new Map<string, string[]>();
  const byPhone = new Map<string, string[]>();

  for (const s of students) {
    if (s.status === 'merged') continue;
    const normEmail = s.email.trim().toLowerCase();
    if (normEmail) {
      byEmail.set(normEmail, [...(byEmail.get(normEmail) ?? []), s.id]);
    }
    const normPhone = s.phone.replace(/\D/g, '');
    if (normPhone.length >= 7) {
      byPhone.set(normPhone, [...(byPhone.get(normPhone) ?? []), s.id]);
    }
  }

  const groups: DuplicateGroup[] = [];
  for (const [value, ids] of byEmail.entries()) {
    if (ids.length > 1) groups.push({ reason: 'email', value, studentIds: ids });
  }
  for (const [value, ids] of byPhone.entries()) {
    if (ids.length > 1) groups.push({ reason: 'phone', value, studentIds: ids });
  }
  return groups;
}

/** Merge a duplicate student record into a primary record preserving classes and notes. */
export function mergeStudentRecords(
  students: readonly StudentRecord[],
  primaryId: string,
  duplicateId: string,
): StudentRecord[] {
  const primary = students.find((s) => s.id === primaryId);
  const dup = students.find((s) => s.id === duplicateId);
  if (!primary || !dup || primaryId === duplicateId) return [...students];

  const mergedClasses = Array.from(new Set([...primary.classIds, ...dup.classIds]));
  const combinedNotes = [primary.notes, dup.notes ? `[Merged from ${dup.fullName}]: ${dup.notes}` : '']
    .filter(Boolean)
    .join(' ');

  return students.map((s) => {
    if (s.id === primaryId) {
      return {
        ...s,
        phone: s.phone || dup.phone,
        email: s.email || dup.email,
        classIds: mergedClasses,
        notes: combinedNotes,
      };
    }
    if (s.id === duplicateId) {
      return { ...s, status: 'merged', mergedIntoId: primaryId };
    }
    return s;
  });
}

/** Escape and serialize students to CSV format safe against spreadsheet formula injection. */
export function exportStudentsToCsv(students: readonly StudentRecord[]): string {
  const neutralizeFormula = (value: string): string =>
    /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

  const quote = (value: string): string => `"${neutralizeFormula(value).replace(/"/g, '""')}"`;
  const header = 'fullName,email,phone,status,classes,notes';
  const rows = students.map((s) =>
    [s.fullName, s.email, s.phone, s.status, s.classIds.join(';'), s.notes].map(quote).join(','),
  );
  return [header, ...rows].join('\n');
}

/** Format an ISO timestamp in Gregorian or Jalali (Persian) calendar with zero external deps. */
export function formatDisplayDate(
  isoString: string,
  calendar: 'gregorian' | 'jalali',
  locale: 'en' | 'fa',
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  if (calendar === 'jalali') {
    try {
      return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US-u-ca-persian', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(date);
    } catch {
      return isoString.slice(0, 10);
    }
  }

  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
