/**
 * Pure, explainable, camera-free anti-cheating risk scoring engine.
 *
 * Design invariants:
 * - Never auto-fails on a single non-device client signal (every signal is capped below high threshold).
 * - Mobile brief backgrounding (< 1,500 ms) is dampened as a notification-shade false-positive guard.
 * - Produces an auditable per-signal breakdown explaining exact points added and caveats.
 */

export type RiskLevel = 'low' | 'medium' | 'high';

export type SignalReliability = 'high' | 'medium' | 'low' | 'infeasible';

export interface SignalDefinition {
  readonly key: string;
  readonly labelEn: string;
  readonly labelFa: string;
  readonly category: 'focus' | 'viewport' | 'clipboard' | 'session' | 'environment' | 'network' | 'behavior' | 'server';
  readonly defaultWeight: number;
  readonly cap: number;
  readonly reliability: SignalReliability;
  readonly detects: string;
  readonly falsePositiveRisk: string;
}

export interface SignalEventCounts {
  readonly [signalKey: string]: number;
}

export interface RiskPolicyConfig {
  readonly mediumThreshold: number;
  readonly highThreshold: number;
  readonly mobileMode: boolean;
  readonly disabledSignals: readonly string[];
  readonly weightOverrides?: Readonly<Record<string, number>>;
}

export interface SignalBreakdownItem {
  readonly key: string;
  readonly labelEn: string;
  readonly labelFa: string;
  readonly rawCount: number;
  readonly effectiveWeight: number;
  readonly cap: number;
  readonly dampeningFactor: number;
  readonly awardedPoints: number;
  readonly wasCapped: boolean;
  readonly caveat: string;
}

export interface RiskEvaluationResult {
  readonly totalScore: number;
  readonly riskLevel: RiskLevel;
  readonly requiresHumanReview: boolean;
  readonly autoFailAllowed: false;
  readonly singleSignalCanTriggerHigh: boolean;
  readonly breakdown: readonly SignalBreakdownItem[];
}

export const MOBILE_DAMPENING_SIGNALS = new Set<string>([
  'tab_switch',
  'copy_cut_attempt',
  'fullscreen_exit',
  'devtools_heuristic',
]);

export const MOBILE_DAMPENING_FACTOR = 0.65;

export const MAX_RISK_SCORE = 100;

/** Canonical Phase 0 signal catalog matching /docs/phase-0/RISK_SCORING.md. */
export const SIGNAL_CATALOG: readonly SignalDefinition[] = [
  {
    key: 'tab_switch',
    labelEn: 'Tab / App Switch (> 1.5s)',
    labelFa: 'خروج از تب یا برنامه (بیش از ۱.۵ ثانیه)',
    category: 'focus',
    defaultWeight: 6,
    cap: 30,
    reliability: 'medium',
    detects: 'visibilitychange hidden and blur duration beyond transient mobile grace period.',
    falsePositiveRisk: 'Mobile notification shade, incoming calls, OS autofill prompts.',
  },
  {
    key: 'fullscreen_exit',
    labelEn: 'Fullscreen Exit',
    labelFa: 'خروج از حالت تمام‌صفحه',
    category: 'viewport',
    defaultWeight: 8,
    cap: 24,
    reliability: 'medium',
    detects: 'Fullscreen API exit while attempt timer is active.',
    falsePositiveRisk: 'System dialogs; disabled with graceful fallback on iOS Safari.',
  },
  {
    key: 'paste_large',
    labelEn: 'Large Paste (≥ 80 chars)',
    labelFa: 'چسباندن متن طولانی (۸۰ کاراکتر یا بیشتر)',
    category: 'clipboard',
    defaultWeight: 14,
    cap: 28,
    reliability: 'high',
    detects: 'Clipboard paste ≥ 80 characters into writing or short-answer fields.',
    falsePositiveRisk: 'Legitimate offline drafting; review alongside elapsed time and typing stats.',
  },
  {
    key: 'copy_cut_attempt',
    labelEn: 'Copy / Cut / Context Menu',
    labelFa: 'تلاش برای کپی یا برش متن',
    category: 'clipboard',
    defaultWeight: 3,
    cap: 12,
    reliability: 'low',
    detects: 'Blocked copy, cut, drag, or context menu action on exam text.',
    falsePositiveRisk: 'High on touch screens where long-press triggers unintended selection.',
  },
  {
    key: 'multi_tab',
    labelEn: 'Duplicate Browser Tab',
    labelFa: 'باز کردن تب تکراری آزمون',
    category: 'session',
    defaultWeight: 15,
    cap: 30,
    reliability: 'high',
    detects: 'BroadcastChannel / localStorage lock overlap exceeding 3 seconds.',
    falsePositiveRisk: 'Accidental browser session restore; requires > 3s overlap to count.',
  },
  {
    key: 'concurrent_device',
    labelEn: 'Concurrent Device Session',
    labelFa: 'استفاده همزمان از دو دستگاه',
    category: 'session',
    defaultWeight: 35,
    cap: 70,
    reliability: 'high',
    detects: 'Server sees two distinct lightweight device hashes active on one link.',
    falsePositiveRisk: 'Very low; strongest indicator of link forwarding. Alerts proctor.',
  },
  {
    key: 'devtools_heuristic',
    labelEn: 'DevTools Heuristic (Weak)',
    labelFa: 'احتمال باز شدن ابزار توسعه‌دهنده (ضعیف)',
    category: 'environment',
    defaultWeight: 4,
    cap: 8,
    reliability: 'low',
    detects: 'Viewport outer/inner dimension delta exceeding heuristic threshold.',
    falsePositiveRisk: 'High: split-screen panes, browser zoom, accessibility magnifiers, mobile keyboard.',
  },
  {
    key: 'clock_drift',
    labelEn: 'Client Clock Drift (> 60s)',
    labelFa: 'اختلاف ساعت دستگاه با سرور (بیش از ۶۰ ثانیه)',
    category: 'environment',
    defaultWeight: 10,
    cap: 20,
    reliability: 'medium',
    detects: 'Device wall clock diverges from server clock beyond 60 seconds.',
    falsePositiveRisk: 'Incorrect device timezone or disabled automatic NTP sync.',
  },
  {
    key: 'offline_gap',
    labelEn: 'Long Offline Gap (> 90s)',
    labelFa: 'قطع اتصال طولانی (بیش از ۹۰ ثانیه)',
    category: 'network',
    defaultWeight: 6,
    cap: 18,
    reliability: 'low',
    detects: 'Sync heartbeat missing for over 90 seconds while attempt is running.',
    falsePositiveRisk: 'High on unstable cellular or campus Wi-Fi; correlate with reconnect burst.',
  },
  {
    key: 'typing_paste_ratio',
    labelEn: 'High Paste Ratio (> 65%)',
    labelFa: 'نسبت بالای متن چسبانده‌شده (بیش از ۶۵٪)',
    category: 'behavior',
    defaultWeight: 18,
    cap: 18,
    reliability: 'high',
    detects: 'Aggregate typing statistics only (never raw keystrokes) on essays ≥ 100 chars.',
    falsePositiveRisk: 'Low; indicates text likely composed outside the exam editor.',
  },
  {
    key: 'response_timing_uniform',
    labelEn: 'Uniform Fast Timing',
    labelFa: 'زمان‌بندی یکنواخت و بسیار سریع',
    category: 'behavior',
    defaultWeight: 12,
    cap: 12,
    reliability: 'medium',
    detects: 'Unusually low variance on rapid multiple-choice selections (< 2s avg).',
    falsePositiveRisk: 'Strong students answering easy review questions quickly.',
  },
  {
    key: 'cross_student_similarity',
    labelEn: 'Cross-Student Similarity',
    labelFa: 'شباهت بالا با پاسخ‌های دانش‌آموز دیگر',
    category: 'server',
    defaultWeight: 32,
    cap: 32,
    reliability: 'high',
    detects: 'Post-hoc worker MinHash/shingling Jaccard ≥ 0.72 or identical wrong-answer correlation.',
    falsePositiveRisk: 'Short formulaic answers or shared classroom templates.',
  },
  {
    key: 'ios_screenshot',
    labelEn: 'iOS Screenshot Detection (N/A)',
    labelFa: 'تشخیص اسکرین‌شات در iOS (غیرممکن)',
    category: 'environment',
    defaultWeight: 0,
    cap: 0,
    reliability: 'infeasible',
    detects: 'Not reliably observable inside mobile web browsers.',
    falsePositiveRisk: 'Documented under Honesty Clause: always disabled (weight 0).',
  },
];

export const DEFAULT_RISK_POLICY: RiskPolicyConfig = {
  mediumThreshold: 30,
  highThreshold: 60,
  mobileMode: false,
  disabledSignals: ['ios_screenshot'],
};

/** Classify numeric score into explainable risk tier without auto-failing. */
export function classifyRiskLevel(
  score: number,
  policy: Pick<RiskPolicyConfig, 'mediumThreshold' | 'highThreshold'>,
): RiskLevel {
  if (score >= policy.highThreshold) return 'high';
  if (score >= policy.mediumThreshold) return 'medium';
  return 'low';
}

/**
 * Evaluate weighted, capped, explainable risk score from aggregated signal counts.
 * @param counts Map of signal key to occurrence count.
 * @param policy Per-exam thresholds, mobile dampening toggle, and overrides.
 * @param catalog Optional custom catalog for testing Open/Closed extensibility.
 */
export function evaluateRiskScore(
  counts: SignalEventCounts,
  policy: RiskPolicyConfig = DEFAULT_RISK_POLICY,
  catalog: readonly SignalDefinition[] = SIGNAL_CATALOG,
): RiskEvaluationResult {
  const disabled = new Set(policy.disabledSignals);
  const breakdown: SignalBreakdownItem[] = [];
  let rawTotal = 0;

  for (const signal of catalog) {
    if (disabled.has(signal.key) || signal.reliability === 'infeasible') continue;

    const rawCount = Math.max(0, Math.floor(counts[signal.key] ?? 0));
    if (rawCount === 0) continue;

    const effectiveWeight = Math.max(0, policy.weightOverrides?.[signal.key] ?? signal.defaultWeight);
    const dampeningFactor =
      policy.mobileMode && MOBILE_DAMPENING_SIGNALS.has(signal.key) ? MOBILE_DAMPENING_FACTOR : 1;
    const unCapped = rawCount * effectiveWeight * dampeningFactor;
    const awardedPoints = Math.min(signal.cap, Math.round(unCapped * 10) / 10);

    rawTotal += awardedPoints;
    breakdown.push({
      key: signal.key,
      labelEn: signal.labelEn,
      labelFa: signal.labelFa,
      rawCount,
      effectiveWeight,
      cap: signal.cap,
      dampeningFactor,
      awardedPoints,
      wasCapped: unCapped > signal.cap,
      caveat: signal.falsePositiveRisk,
    });
  }

  const totalScore = Math.min(MAX_RISK_SCORE, Math.round(rawTotal * 10) / 10);
  const riskLevel = classifyRiskLevel(totalScore, policy);
  const singleSignalCanTriggerHigh = breakdown.some((item) => item.awardedPoints >= policy.highThreshold);

  return {
    totalScore,
    riskLevel,
    requiresHumanReview: riskLevel !== 'low',
    autoFailAllowed: false,
    singleSignalCanTriggerHigh,
    breakdown: [...breakdown].sort((a, b) => b.awardedPoints - a.awardedPoints),
  };
}
