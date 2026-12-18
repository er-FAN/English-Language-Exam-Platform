/**
 * Personal exam link security module (Web Crypto API, zero external deps).
 *
 * Security invariants:
 * - Raw link tokens use 256-bit CSPRNG entropy (32 bytes, base64url encoded) and are returned ONCE at creation.
 * - Stored records contain ONLY the SHA-256 hex digest (`tokenHash`) and a short non-secret display hint.
 * - Optional PIN / birth-year challenges store salted SHA-256 hashes, never plaintext.
 * - Constant-time hex comparison prevents timing side-channels.
 * - Single-device binding uses a heuristic device hash; opening from a second device triggers an alert flag
 *   for human review rather than silent auto-disqualification.
 */

export type PersonalLinkStatus = 'active' | 'revoked' | 'expired';

export interface PersonalExamLinkRecord {
  readonly id: string;
  readonly examId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly tokenHash: string;
  readonly tokenHint: string;
  readonly status: PersonalLinkStatus;
  readonly validFromIso: string;
  readonly expiresAtIso: string;
  readonly singleDeviceBinding: boolean;
  readonly boundDeviceHash: string | null;
  readonly requirePin: boolean;
  readonly pinSalt: string | null;
  readonly pinHash: string | null;
  readonly failedAttempts: number;
  readonly lockedUntilIso: string | null;
  readonly multiDeviceAlerts: number;
  readonly lastUsedAtIso: string | null;
  readonly revokedReason: string | null;
  readonly createdAtIso: string;
}

export interface IssuePersonalLinkInput {
  readonly id: string;
  readonly examId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly validFromIso: string;
  readonly expiresAtIso: string;
  readonly singleDeviceBinding: boolean;
  readonly pinChallenge?: string;
  readonly nowIso: string;
}

export interface IssuedPersonalLink {
  /** Safe to store in DB/state — contains ONLY hashes, never raw token or PIN. */
  readonly record: PersonalExamLinkRecord;
  /** Shown ONCE to admin for delivery; discard immediately after copy/share. */
  readonly rawToken: string;
}

export type VerifyLinkCode =
  | 'VALID'
  | 'NOT_FOUND'
  | 'REVOKED'
  | 'NOT_YET_VALID'
  | 'EXPIRED'
  | 'LOCKED'
  | 'INVALID_PIN'
  | 'DEVICE_MISMATCH_ALERT';

export interface VerifyLinkResult {
  readonly allowed: boolean;
  readonly code: VerifyLinkCode;
  readonly message: string;
  readonly updatedRecord: PersonalExamLinkRecord | null;
}

export const LINK_MAX_FAILED_ATTEMPTS = 5;
export const LINK_LOCKOUT_MS = 15 * 60 * 1000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Constant-time string comparison for fixed-length hex digests. */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Compute lowercase SHA-256 hex digest using Web Crypto. */
export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

/** Generate a 256-bit cryptographically random token (base64url, 43 chars). */
export function generate256BitToken(): string {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

/** Generate a 128-bit random salt hex string for PIN/birth-year hashing. */
function generateSaltHex(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

/** Hash a PIN/birth-year challenge with an explicit per-link salt. */
export async function hashPinChallenge(pin: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${pin.trim()}`);
}

/** Issue a personal exam link returning the once-only raw token and hash-only stored record. */
export async function issuePersonalLink(input: IssuePersonalLinkInput): Promise<IssuedPersonalLink> {
  const startMs = Date.parse(input.validFromIso);
  const endMs = Date.parse(input.expiresAtIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    throw new Error('Link expiry time must be after start time.');
  }

  const trimmedPin = input.pinChallenge?.trim() ?? '';
  if (trimmedPin.length > 0 && !/^\d{4,6}$/.test(trimmedPin)) {
    throw new Error('PIN or birth-year challenge must be 4 to 6 digits.');
  }

  const rawToken = generate256BitToken();
  const tokenHash = await sha256Hex(rawToken);
  const tokenHint = `${rawToken.slice(0, 4)}…${rawToken.slice(-4)}`;

  let pinSalt: string | null = null;
  let pinHash: string | null = null;
  if (trimmedPin.length > 0) {
    pinSalt = generateSaltHex();
    pinHash = await hashPinChallenge(trimmedPin, pinSalt);
  }

  const record: PersonalExamLinkRecord = {
    id: input.id,
    examId: input.examId,
    studentId: input.studentId,
    studentName: input.studentName,
    tokenHash,
    tokenHint,
    status: 'active',
    validFromIso: input.validFromIso,
    expiresAtIso: input.expiresAtIso,
    singleDeviceBinding: input.singleDeviceBinding,
    boundDeviceHash: null,
    requirePin: trimmedPin.length > 0,
    pinSalt,
    pinHash,
    failedAttempts: 0,
    lockedUntilIso: null,
    multiDeviceAlerts: 0,
    lastUsedAtIso: null,
    revokedReason: null,
    createdAtIso: input.nowIso,
  };

  return { record, rawToken };
}

/** Revoke an active link immediately so future lookups fail closed. */
export function revokePersonalLink(
  record: PersonalExamLinkRecord,
  reason: string,
): PersonalExamLinkRecord {
  return {
    ...record,
    status: 'revoked',
    revokedReason: reason.trim() || 'Revoked by administrator',
  };
}

/**
 * Verify a candidate personal exam link token against stored hash-only records.
 * Applies validity window, revocation, PIN challenge with 5-attempt/15m lockout,
 * and heuristic single-device binding with multi-device alert tracking.
 */
export async function verifyPersonalLink(
  records: readonly PersonalExamLinkRecord[],
  rawToken: string,
  options: {
    readonly deviceId: string;
    readonly pinAttempt?: string;
    readonly nowIso: string;
  },
): Promise<VerifyLinkResult> {
  const cleaned = rawToken.trim();
  if (cleaned.length < 16) {
    return { allowed: false, code: 'NOT_FOUND', message: 'Invalid or unrecognized exam link token.', updatedRecord: null };
  }

  const candidateHash = await sha256Hex(cleaned);
  const record = records.find((r) => safeEqualHex(r.tokenHash, candidateHash));
  if (!record) {
    return { allowed: false, code: 'NOT_FOUND', message: 'Invalid or unrecognized exam link token.', updatedRecord: null };
  }

  const nowMs = Date.parse(options.nowIso);

  if (record.status === 'revoked') {
    return {
      allowed: false,
      code: 'REVOKED',
      message: `This exam link was revoked (${record.revokedReason ?? 'admin action'}).`,
      updatedRecord: record,
    };
  }

  if (record.lockedUntilIso && Date.parse(record.lockedUntilIso) > nowMs) {
    return {
      allowed: false,
      code: 'LOCKED',
      message: `Link temporarily locked after ${LINK_MAX_FAILED_ATTEMPTS} failed attempts. Try again later.`,
      updatedRecord: record,
    };
  }

  if (nowMs < Date.parse(record.validFromIso)) {
    return {
      allowed: false,
      code: 'NOT_YET_VALID',
      message: 'This exam link is not yet within its scheduled validity window.',
      updatedRecord: record,
    };
  }

  if (nowMs > Date.parse(record.expiresAtIso)) {
    return {
      allowed: false,
      code: 'EXPIRED',
      message: 'This exam link has expired.',
      updatedRecord: { ...record, status: 'expired' },
    };
  }

  if (record.requirePin && record.pinSalt && record.pinHash) {
    const attemptHash = await hashPinChallenge(options.pinAttempt ?? '', record.pinSalt);
    if (!safeEqualHex(attemptHash, record.pinHash)) {
      const nextFails = record.failedAttempts + 1;
      const lockedUntilIso =
        nextFails >= LINK_MAX_FAILED_ATTEMPTS ? new Date(nowMs + LINK_LOCKOUT_MS).toISOString() : null;
      const updated: PersonalExamLinkRecord = {
        ...record,
        failedAttempts: nextFails,
        lockedUntilIso,
      };
      return {
        allowed: false,
        code: lockedUntilIso ? 'LOCKED' : 'INVALID_PIN',
        message: lockedUntilIso
          ? `Link locked for 15 minutes after ${LINK_MAX_FAILED_ATTEMPTS} failed PIN attempts.`
          : `Incorrect PIN/birth-year challenge (${nextFails}/${LINK_MAX_FAILED_ATTEMPTS}).`,
        updatedRecord: updated,
      };
    }
  }

  const deviceHash = await sha256Hex(`device:${options.deviceId.trim() || 'unknown'}`);

  if (record.singleDeviceBinding) {
    if (record.boundDeviceHash && !safeEqualHex(record.boundDeviceHash, deviceHash)) {
      const updated: PersonalExamLinkRecord = {
        ...record,
        multiDeviceAlerts: record.multiDeviceAlerts + 1,
        lastUsedAtIso: options.nowIso,
      };
      return {
        allowed: false,
        code: 'DEVICE_MISMATCH_ALERT',
        message: 'Second device detected while single-device binding is active. Alert logged for proctor review.',
        updatedRecord: updated,
      };
    }
  }

  const updated: PersonalExamLinkRecord = {
    ...record,
    failedAttempts: 0,
    lockedUntilIso: null,
    boundDeviceHash: record.boundDeviceHash ?? (record.singleDeviceBinding ? deviceHash : null),
    lastUsedAtIso: options.nowIso,
  };

  return {
    allowed: true,
    code: 'VALID',
    message: `Verified for ${record.studentName}. Ready to launch exam session.`,
    updatedRecord: updated,
  };
}
