/**
 * Append-only SHA-256 hash-chained audit ledger.
 *
 * Each entry binds `prevHash` to a canonical serialization of its own fields so any
 * retroactive alteration, deletion, or reordering invalidates the chain from that sequence forward.
 */

export const GENESIS_AUDIT_HASH = '0'.repeat(64);

export interface AuditPayload {
  readonly seq: number;
  readonly actorId: string;
  readonly actorRole: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly summary: string;
  readonly reason: string;
  readonly createdAtIso: string;
}

export interface AuditEntry extends AuditPayload {
  readonly prevHash: string;
  readonly entryHash: string;
}

export interface AuditVerificationResult {
  readonly valid: boolean;
  readonly checkedCount: number;
  readonly brokenAtSeq: number | null;
  readonly message: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Compute deterministic SHA-256 digest of prevHash + canonical entry payload. */
export async function computeAuditEntryHash(
  prevHash: string,
  payload: AuditPayload,
): Promise<string> {
  const canonical = JSON.stringify({
    prevHash,
    seq: payload.seq,
    actorId: payload.actorId,
    actorRole: payload.actorRole,
    action: payload.action,
    entityType: payload.entityType,
    entityId: payload.entityId,
    summary: payload.summary,
    reason: payload.reason,
    createdAtIso: payload.createdAtIso,
  });
  const encoded = new TextEncoder().encode(canonical);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', encoded));
  return bytesToHex(digest);
}

/** Append a new immutable entry chained to the latest existing entry hash. */
export async function appendAuditEntry(
  chain: readonly AuditEntry[],
  input: Omit<AuditPayload, 'seq'>,
): Promise<AuditEntry> {
  const last = chain[chain.length - 1];
  const prevHash = last ? last.entryHash : GENESIS_AUDIT_HASH;
  const seq = last ? last.seq + 1 : 1;
  const payload: AuditPayload = { seq, ...input };
  const entryHash = await computeAuditEntryHash(prevHash, payload);
  return { ...payload, prevHash, entryHash };
}

/** Verify full hash-chain continuity and payload integrity from genesis. */
export async function verifyAuditChain(
  chain: readonly AuditEntry[],
): Promise<AuditVerificationResult> {
  let expectedPrev = GENESIS_AUDIT_HASH;

  for (const entry of chain) {
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: chain.length,
        brokenAtSeq: entry.seq,
        message: `Chain link mismatch at seq #${entry.seq} (unexpected prevHash).`,
      };
    }
    const recomputed = await computeAuditEntryHash(entry.prevHash, {
      seq: entry.seq,
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
      reason: entry.reason,
      createdAtIso: entry.createdAtIso,
    });
    if (recomputed !== entry.entryHash) {
      return {
        valid: false,
        checkedCount: chain.length,
        brokenAtSeq: entry.seq,
        message: `Payload tampering detected at seq #${entry.seq} (entryHash mismatch).`,
      };
    }
    expectedPrev = entry.entryHash;
  }

  return {
    valid: true,
    checkedCount: chain.length,
    brokenAtSeq: null,
    message: `All ${chain.length} audit log entries verified intact.`,
  };
}
