import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportStudentsToCsv,
  findDuplicateStudents,
  formatDisplayDate,
  generateJoinCode,
  mergeStudentRecords,
  parseStudentsCsv,
  type StudentRecord,
} from './studentsClasses';

const SAMPLE_STUDENTS: StudentRecord[] = [
  {
    id: 'st-1',
    fullName: 'Sara Ahmadi',
    email: 'sara@example.edu',
    phone: '+989121112233',
    status: 'active',
    classIds: ['c-1'],
    notes: 'Prefers evening exams.',
    createdAtIso: '2026-11-10T08:00:00.000Z',
  },
  {
    id: 'st-2',
    fullName: 'S. Ahmadi',
    email: 'sara@example.edu',
    phone: '',
    status: 'active',
    classIds: ['c-2'],
    notes: 'Imported duplicate.',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  },
];

test('generateJoinCode is deterministic for identical seed', () => {
  assert.equal(generateJoinCode('ielts', 42), generateJoinCode('ielts', 42));
  assert.notEqual(generateJoinCode('ielts', 42), generateJoinCode('ielts', 43));
});

test('parseStudentsCsv parses valid rows and reports invalid rows explicitly', () => {
  const csv = [
    'fullName,email,phone,notes',
    'Ali Rezaei,ALI@Example.edu,+989120001111,Morning cohort',
    'X,bad-email,,Missing contact',
  ].join('\n');
  const parsed = parseStudentsCsv(csv);
  assert.equal(parsed.validRows.length, 1);
  assert.equal(parsed.validRows[0]?.email, 'ali@example.edu');
  assert.equal(parsed.errors.length, 1);
});

test('detects and merges duplicate students while preserving classes and notes', () => {
  const dups = findDuplicateStudents(SAMPLE_STUDENTS);
  assert.equal(dups.length, 1);
  assert.equal(dups[0]?.reason, 'email');

  const merged = mergeStudentRecords(SAMPLE_STUDENTS, 'st-1', 'st-2');
  const primary = merged.find((s) => s.id === 'st-1');
  const secondary = merged.find((s) => s.id === 'st-2');
  assert.deepEqual(primary?.classIds, ['c-1', 'c-2']);
  assert.equal(secondary?.status, 'merged');
  assert.equal(findDuplicateStudents(merged).length, 0);
});

test('CSV export neutralizes spreadsheet formula injection characters', () => {
  const csv = exportStudentsToCsv([
    {
      ...SAMPLE_STUDENTS[0],
      fullName: '=HYPERLINK("http://evil")',
    },
  ]);
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));
});

test('formatDisplayDate renders Jalali and Gregorian dates cleanly', () => {
  const greg = formatDisplayDate('2026-12-18T12:00:00.000Z', 'gregorian', 'en');
  const jalali = formatDisplayDate('2026-12-18T12:00:00.000Z', 'jalali', 'fa');
  assert.ok(greg.includes('2026'));
  assert.ok(jalali.length > 4);
});
