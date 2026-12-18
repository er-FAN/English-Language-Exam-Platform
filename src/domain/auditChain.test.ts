import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendAuditEntry,
  verifyAuditChain,
  type AuditEntry,
} from './auditChain';

test('hash-chained audit log verifies intact entries and detects payload tampering', async () => {
  let chain: AuditEntry[] = [];
  const e1 = await appendAuditEntry(chain, {
    actorId: 'u-admin',
    actorRole: 'super_admin',
    action: 'auth.mfa_verified',
    entityType: 'session',
    entityId: 'sess-1',
    summary: 'Admin completed TOTP step-up.',
    reason: 'Routine login',
    createdAtIso: '2026-12-18T10:00:00.000Z',
  });
  chain = [e1];

  const e2 = await appendAuditEntry(chain, {
    actorId: 'u-admin',
    actorRole: 'super_admin',
    action: 'class.created',
    entityType: 'class',
    entityId: 'c-1',
    summary: 'Created class IELTS Cohort A.',
    reason: 'New semester',
    createdAtIso: '2026-12-18T10:05:00.000Z',
  });
  chain = [e1, e2];

  const ok = await verifyAuditChain(chain);
  assert.equal(ok.valid, true);
  assert.equal(ok.brokenAtSeq, null);

  // Tamper with entry #1 summary
  const tampered: AuditEntry[] = [
    { ...e1, summary: 'Tampered summary text.' },
    e2,
  ];
  const bad = await verifyAuditChain(tampered);
  assert.equal(bad.valid, false);
  assert.equal(bad.brokenAtSeq, 1);
});

test('detects missing entry (broken prevHash link)', async () => {
  const e1 = await appendAuditEntry([], {
    actorId: 'u-admin',
    actorRole: 'admin',
    action: 'a',
    entityType: 'student',
    entityId: '1',
    summary: 'First',
    reason: '',
    createdAtIso: '2026-12-18T10:00:00.000Z',
  });
  const e2 = await appendAuditEntry([e1], {
    actorId: 'u-admin',
    actorRole: 'admin',
    action: 'b',
    entityType: 'student',
    entityId: '2',
    summary: 'Second',
    reason: '',
    createdAtIso: '2026-12-18T10:01:00.000Z',
  });
  const result = await verifyAuditChain([e2]);
  assert.equal(result.valid, false);
  assert.equal(result.brokenAtSeq, 2);
});
