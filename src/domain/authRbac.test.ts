import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ROLES,
  DomainAuthError,
  LOCKOUT_DURATION_MS,
  assertAuthorized,
  checkAuthorization,
  isAccountLocked,
  recordFailedLogin,
} from './authRbac';

test('staff roles without 2FA are blocked with MFA_REQUIRED', () => {
  const verdict = checkAuthorization(
    { userId: 'u1', role: 'admin', mfaVerified: false },
    'students:read',
  );
  assert.deepEqual(verdict, { allowed: false, reason: 'MFA_REQUIRED' });
  assert.throws(
    () => assertAuthorized({ userId: 'u1', role: 'super_admin', mfaVerified: false }, 'audit:verify'),
    (err: unknown) => err instanceof DomainAuthError && err.code === 'MFA_REQUIRED',
  );
});

test('students can only access student:self_read and never admin permissions', () => {
  const student = { userId: 's1', role: 'student' as const, mfaVerified: false };
  assert.equal(checkAuthorization(student, 'student:self_read').allowed, true);
  assert.equal(checkAuthorization(student, 'students:read').allowed, false);
  assert.equal(checkAuthorization(student, 'audit:read').allowed, false);
});

test('only super_admin can verify audit hash chain', () => {
  for (const role of ALL_ROLES) {
    const allowed = checkAuthorization({ userId: 'u', role, mfaVerified: true }, 'audit:verify').allowed;
    assert.equal(allowed, role === 'super_admin');
  }
});

test('account locks out after 5 consecutive failed logins and unlocks after duration', () => {
  const t0 = 1_700_000_000_000;
  let state = { failedCount: 0, lockedUntilMs: null as number | null };
  for (let i = 0; i < 4; i += 1) {
    state = recordFailedLogin(state, t0);
    assert.equal(isAccountLocked(state, t0), false);
  }
  state = recordFailedLogin(state, t0);
  assert.equal(isAccountLocked(state, t0 + 1000), true);
  assert.equal(isAccountLocked(state, t0 + LOCKOUT_DURATION_MS + 1), false);
});
