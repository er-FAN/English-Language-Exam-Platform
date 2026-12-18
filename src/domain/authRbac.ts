/**
 * Pure RBAC authorization policy, mandatory 2FA step-up guard, and brute-force lockout logic.
 *
 * Security invariants:
 * - Every staff role (super_admin, admin, author, grader, proctor) MUST satisfy mfaVerified
 *   before performing any admin-surface action.
 * - Authorization is enforced in the service/domain layer, never solely in the UI.
 */

export type RoleCode = 'super_admin' | 'admin' | 'author' | 'grader' | 'proctor' | 'student';

export type Permission =
  | 'students:read'
  | 'students:write'
  | 'students:merge'
  | 'classes:manage'
  | 'classes:decide_request'
  | 'questions:write'
  | 'exams:manage'
  | 'grading:score'
  | 'integrity:decide'
  | 'audit:read'
  | 'audit:verify'
  | 'student:self_read';

export const ALL_ROLES: readonly RoleCode[] = [
  'super_admin',
  'admin',
  'author',
  'grader',
  'proctor',
  'student',
];

export const ALL_PERMISSIONS: readonly Permission[] = [
  'students:read',
  'students:write',
  'students:merge',
  'classes:manage',
  'classes:decide_request',
  'questions:write',
  'exams:manage',
  'grading:score',
  'integrity:decide',
  'audit:read',
  'audit:verify',
  'student:self_read',
];

export const STAFF_ROLES: ReadonlySet<RoleCode> = new Set([
  'super_admin',
  'admin',
  'author',
  'grader',
  'proctor',
]);

/** Explicit least-privilege role-to-permission matrix. */
export const ROLE_PERMISSIONS: Readonly<Record<RoleCode, ReadonlySet<Permission>>> = {
  super_admin: new Set<Permission>(ALL_PERMISSIONS),
  admin: new Set<Permission>([
    'students:read',
    'students:write',
    'students:merge',
    'classes:manage',
    'classes:decide_request',
    'questions:write',
    'exams:manage',
    'grading:score',
    'integrity:decide',
    'audit:read',
  ]),
  author: new Set<Permission>(['questions:write']),
  grader: new Set<Permission>(['students:read', 'grading:score']),
  proctor: new Set<Permission>(['students:read', 'integrity:decide']),
  student: new Set<Permission>(['student:self_read']),
};

export interface AuthActor {
  readonly userId: string;
  readonly role: RoleCode;
  readonly mfaVerified: boolean;
}

export class DomainAuthError extends Error {
  readonly code: 'UNAUTHORIZED' | 'MFA_REQUIRED' | 'FORBIDDEN' | 'ACCOUNT_LOCKED';
  constructor(
    code: 'UNAUTHORIZED' | 'MFA_REQUIRED' | 'FORBIDDEN' | 'ACCOUNT_LOCKED',
    message: string,
  ) {
    super(message);
    this.name = 'DomainAuthError';
    this.code = code;
  }
}

export interface AuthCheckResult {
  readonly allowed: boolean;
  readonly reason?: 'UNAUTHORIZED' | 'MFA_REQUIRED' | 'FORBIDDEN';
}

/** Check whether an actor is permitted to execute a permission (non-throwing helper). */
export function checkAuthorization(
  actor: AuthActor | null,
  permission: Permission,
): AuthCheckResult {
  if (!actor) return { allowed: false, reason: 'UNAUTHORIZED' };
  if (STAFF_ROLES.has(actor.role) && permission !== 'student:self_read' && !actor.mfaVerified) {
    return { allowed: false, reason: 'MFA_REQUIRED' };
  }
  const perms = ROLE_PERMISSIONS[actor.role];
  if (!perms.has(permission)) {
    return { allowed: false, reason: 'FORBIDDEN' };
  }
  return { allowed: true };
}

/** Guard that throws typed DomainAuthError when access is denied. */
export function assertAuthorized(actor: AuthActor | null, permission: Permission): void {
  const verdict = checkAuthorization(actor, permission);
  if (verdict.allowed) return;
  if (verdict.reason === 'UNAUTHORIZED') {
    throw new DomainAuthError('UNAUTHORIZED', 'Authentication is required.');
  }
  if (verdict.reason === 'MFA_REQUIRED') {
    throw new DomainAuthError('MFA_REQUIRED', '2FA verification is required for staff actions.');
  }
  throw new DomainAuthError('FORBIDDEN', `Role lacks permission: ${permission}`);
}

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export interface LockoutState {
  readonly failedCount: number;
  readonly lockedUntilMs: number | null;
}

/** Apply brute-force tracking policy using an injected timestamp (`nowMs`). */
export function recordFailedLogin(current: LockoutState, nowMs: number): LockoutState {
  const nextCount = current.failedCount + 1;
  if (nextCount >= MAX_FAILED_LOGINS) {
    return {
      failedCount: nextCount,
      lockedUntilMs: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return { failedCount: nextCount, lockedUntilMs: current.lockedUntilMs };
}

/** Check whether an account is currently locked out at `nowMs`. */
export function isAccountLocked(state: LockoutState, nowMs: number): boolean {
  return state.lockedUntilMs !== null && state.lockedUntilMs > nowMs;
}
