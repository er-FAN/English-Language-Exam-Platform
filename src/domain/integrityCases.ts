/**
 * Human-in-the-loop integrity case review workflow.
 *
 * Security & fairness invariants:
 * - Zero auto-disqualification: every resolution requires a human reviewer.
 * - Closing any case requires a written rationale (>= 8 chars) recorded in the audit log.
 */

import type { RiskLevel, SignalBreakdownItem } from './riskScoring';

export type IntegrityCaseStatus =
  | 'open'
  | 'in_review'
  | 'dismissed'
  | 'confirmed_minor'
  | 'confirmed_major'
  | 'reexam_required';

export interface IntegrityCaseRecord {
  readonly id: string;
  readonly attemptId: string;
  readonly examTitle: string;
  readonly studentName: string;
  readonly riskScore: number;
  readonly riskLevel: RiskLevel;
  readonly status: IntegrityCaseStatus;
  readonly breakdown: readonly SignalBreakdownItem[];
  readonly similaritySummary: string | null;
  readonly deviceClass: 'desktop' | 'mobile';
  readonly decidedBy: string | null;
  readonly decisionReason: string;
  readonly decidedAtIso: string | null;
}

export interface CaseDecisionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly updated?: IntegrityCaseRecord;
}

export const TERMINAL_CASE_STATUSES: ReadonlySet<IntegrityCaseStatus> = new Set([
  'dismissed',
  'confirmed_minor',
  'confirmed_major',
  'reexam_required',
]);

export const CASE_STATUS_LABELS: Readonly<Record<IntegrityCaseStatus, string>> = {
  open: 'Open (Pending Review)',
  in_review: 'In Review',
  dismissed: 'Dismissed (No Action)',
  confirmed_minor: 'Confirmed Minor',
  confirmed_major: 'Confirmed Major',
  reexam_required: 'Re-exam Required',
};

/** Apply a human decision to an integrity case enforcing mandatory written rationale. */
export function resolveIntegrityCase(
  record: IntegrityCaseRecord,
  nextStatus: IntegrityCaseStatus,
  reviewerEmail: string,
  reason: string,
  nowIso: string,
): CaseDecisionResult {
  const trimmed = reason.trim();
  if (TERMINAL_CASE_STATUSES.has(nextStatus) && trimmed.length < 8) {
    return {
      ok: false,
      error: 'A written rationale (at least 8 characters) is required before closing an integrity case.',
    };
  }
  return {
    ok: true,
    updated: {
      ...record,
      status: nextStatus,
      decidedBy: reviewerEmail,
      decisionReason: trimmed,
      decidedAtIso: nowIso,
    },
  };
}
