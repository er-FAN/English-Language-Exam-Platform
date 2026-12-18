import test from 'node:test';
import assert from 'node:assert/strict';
import {
  issuePersonalLink,
  revokePersonalLink,
  safeEqualHex,
  sha256Hex,
  verifyPersonalLink,
} from './personalLinks';

test('issuePersonalLink stores ONLY SHA-256 hash and never raw token or plaintext PIN', async () => {
  const issued = await issuePersonalLink({
    id: 'lnk-1',
    examId: 'exam-1',
    studentId: 'st-101',
    studentName: 'Sara Ahmadi',
    validFromIso: '2026-12-18T00:00:00.000Z',
    expiresAtIso: '2026-12-20T00:00:00.000Z',
    singleDeviceBinding: true,
    pinChallenge: '1999',
    nowIso: '2026-12-18T08:00:00.000Z',
  });

  assert.ok(issued.rawToken.length >= 43, '256-bit base64url token should be >=43 chars');
  assert.equal(issued.record.tokenHash.length, 64);
  assert.equal(issued.record.tokenHash, await sha256Hex(issued.rawToken));
  assert.equal(JSON.stringify(issued.record).includes(issued.rawToken), false);
  assert.equal(JSON.stringify(issued.record).includes('1999'), false);
  assert.equal(safeEqualHex(issued.record.tokenHash, issued.record.tokenHash), true);
  assert.equal(safeEqualHex(issued.record.tokenHash, '0'.repeat(64)), false);
});

test('verifyPersonalLink enforces PIN lockout, single-device binding alert, and revocation', async () => {
  const issued = await issuePersonalLink({
    id: 'lnk-2',
    examId: 'exam-1',
    studentId: 'st-102',
    studentName: 'Reza Moradi',
    validFromIso: '2026-12-18T00:00:00.000Z',
    expiresAtIso: '2026-12-25T00:00:00.000Z',
    singleDeviceBinding: true,
    pinChallenge: '2001',
    nowIso: '2026-12-18T08:00:00.000Z',
  });

  // First valid verification binds device A
  const ok1 = await verifyPersonalLink([issued.record], issued.rawToken, {
    deviceId: 'laptop-A',
    pinAttempt: '2001',
    nowIso: '2026-12-18T10:00:00.000Z',
  });
  assert.equal(ok1.allowed, true);
  assert.equal(ok1.code, 'VALID');
  assert.ok(ok1.updatedRecord?.boundDeviceHash);

  // Second device triggers multi-device alert
  const mismatch = await verifyPersonalLink([ok1.updatedRecord!], issued.rawToken, {
    deviceId: 'phone-B',
    pinAttempt: '2001',
    nowIso: '2026-12-18T10:05:00.000Z',
  });
  assert.equal(mismatch.allowed, false);
  assert.equal(mismatch.code, 'DEVICE_MISMATCH_ALERT');
  assert.equal(mismatch.updatedRecord?.multiDeviceAlerts, 1);

  // 5 consecutive wrong PIN attempts trigger lockout
  let current = issued.record;
  for (let i = 1; i <= 5; i += 1) {
    const attempt = await verifyPersonalLink([current], issued.rawToken, {
      deviceId: 'laptop-A',
      pinAttempt: '0000',
      nowIso: '2026-12-18T11:00:00.000Z',
    });
    assert.equal(attempt.allowed, false);
    assert.equal(attempt.code, i < 5 ? 'INVALID_PIN' : 'LOCKED');
    current = attempt.updatedRecord!;
  }

  // Even correct PIN fails while locked
  const whileLocked = await verifyPersonalLink([current], issued.rawToken, {
    deviceId: 'laptop-A',
    pinAttempt: '2001',
    nowIso: '2026-12-18T11:05:00.000Z',
  });
  assert.equal(whileLocked.allowed, false);
  assert.equal(whileLocked.code, 'LOCKED');

  // Revocation blocks immediately
  const revoked = revokePersonalLink(issued.record, 'Suspected leak');
  const afterRevoke = await verifyPersonalLink([revoked], issued.rawToken, {
    deviceId: 'laptop-A',
    pinAttempt: '2001',
    nowIso: '2026-12-18T12:00:00.000Z',
  });
  assert.equal(afterRevoke.allowed, false);
  assert.equal(afterRevoke.code, 'REVOKED');
});

test('verifyPersonalLink enforces validity window start and expiry', async () => {
  const issued = await issuePersonalLink({
    id: 'lnk-3',
    examId: 'exam-1',
    studentId: 'st-103',
    studentName: 'Mina Karimi',
    validFromIso: '2026-12-20T09:00:00.000Z',
    expiresAtIso: '2026-12-20T12:00:00.000Z',
    singleDeviceBinding: false,
    nowIso: '2026-12-18T08:00:00.000Z',
  });

  const early = await verifyPersonalLink([issued.record], issued.rawToken, {
    deviceId: 'dev-1',
    nowIso: '2026-12-19T09:00:00.000Z',
  });
  assert.equal(early.code, 'NOT_YET_VALID');

  const late = await verifyPersonalLink([issued.record], issued.rawToken, {
    deviceId: 'dev-1',
    nowIso: '2026-12-21T09:00:00.000Z',
  });
  assert.equal(late.code, 'EXPIRED');
});
