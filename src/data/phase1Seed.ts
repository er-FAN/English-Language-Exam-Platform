import type {
  ClassRecord,
  JoinRequestRecord,
  StudentRecord,
} from '../domain/studentsClasses';

/**
 * Deterministic Phase 1 seed data for the interactive Admin Shell sandbox.
 * Note: In production, the TOTP secret is randomly generated per user and stored encrypted.
 */
export const SANDBOX_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

export const SEED_CLASSES: readonly ClassRecord[] = [
  {
    id: 'cls-ielts-a',
    name: 'IELTS Academic Cohort A',
    joinCode: 'IELTS-24A',
    cefrTarget: 'B2',
    autoApprove: false,
    archived: false,
    createdAtIso: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'cls-gen-b',
    name: 'General English Foundations',
    joinCode: 'GEN-11B',
    cefrTarget: 'B1',
    autoApprove: true,
    archived: false,
    createdAtIso: '2026-10-14T09:30:00.000Z',
  },
  {
    id: 'cls-c1-adv',
    name: 'C1 Writing Workshop',
    joinCode: 'WRIT-C1K',
    cefrTarget: 'C1',
    autoApprove: false,
    archived: false,
    createdAtIso: '2026-11-05T11:00:00.000Z',
  },
];

export const SEED_STUDENTS: readonly StudentRecord[] = [
  {
    id: 'st-101',
    fullName: 'Sara Ahmadi',
    email: 'sara.ahmadi@example.edu',
    phone: '+989121112233',
    status: 'active',
    classIds: ['cls-ielts-a'],
    notes: 'Consistent reading score; morning cohort.',
    createdAtIso: '2026-10-02T10:15:00.000Z',
  },
  {
    id: 'st-102',
    fullName: 'Reza Moradi',
    email: 'reza.moradi@example.edu',
    phone: '+989122223344',
    status: 'active',
    classIds: ['cls-ielts-a', 'cls-c1-adv'],
    notes: 'Approved for +15m accommodation.',
    createdAtIso: '2026-10-03T12:40:00.000Z',
  },
  {
    id: 'st-103',
    fullName: 'Mina Karimi',
    email: 'mina.karimi@example.edu',
    phone: '+989123334455',
    status: 'active',
    classIds: ['cls-gen-b'],
    notes: '',
    createdAtIso: '2026-10-15T09:00:00.000Z',
  },
  {
    id: 'st-104',
    fullName: 'S. Ahmadi (CSV)',
    email: 'sara.ahmadi@example.edu',
    phone: '',
    status: 'active',
    classIds: ['cls-gen-b'],
    notes: 'Imported from legacy spreadsheet.',
    createdAtIso: '2026-11-22T14:20:00.000Z',
  },
  {
    id: 'st-105',
    fullName: 'Amir Hosseini',
    email: 'amir.hosseini@example.edu',
    phone: '+989124445566',
    status: 'inactive',
    classIds: ['cls-gen-b'],
    notes: 'Deferred until spring term.',
    createdAtIso: '2026-11-28T16:10:00.000Z',
  },
];

export const SEED_JOIN_REQUESTS: readonly JoinRequestRecord[] = [
  {
    id: 'req-1',
    classId: 'cls-ielts-a',
    studentId: 'st-103',
    studentName: 'Mina Karimi',
    studentEmail: 'mina.karimi@example.edu',
    status: 'pending',
    requestedAtIso: '2026-12-16T08:30:00.000Z',
  },
  {
    id: 'req-2',
    classId: 'cls-c1-adv',
    studentId: 'st-101',
    studentName: 'Sara Ahmadi',
    studentEmail: 'sara.ahmadi@example.edu',
    status: 'pending',
    requestedAtIso: '2026-12-17T13:15:00.000Z',
  },
];
