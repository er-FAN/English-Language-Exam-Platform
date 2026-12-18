# Phase 0 — Anti-Cheating Risk Scoring & Signal Design

**Core Principle:** Client-side detection is never tamper-proof. All signals feed a **weighted, explainable risk score** that flags attempts for **HUMAN review**. The system **never auto-fails** a candidate on any single signal.

## 1. Signal Catalog, Weights & Honest Reliability Assessment

| Signal Key | Category | What It Detects | Default Weight | Per-Signal Cap | False-Positive Risk & Honesty Note |
|---|---|---|---|---|---|
| `tab_switch` | Focus | `visibilitychange` hidden + `blur` duration | 6 / event (+3 if >10s) | 30 | **Medium:** Mobile notification shade, incoming call banner, OS password autofill. Mitigated by 1,500 ms grace ignore on mobile. |
| `fullscreen_exit` | Viewport | `fullscreenchange` exited while active | 8 / event | 24 | **Medium:** System dialogs, iOS does not support element fullscreen reliably — **disabled/graceful fallback on iOS Safari**. |
| `paste_large` | Clipboard | Paste ≥ 80 chars into writing/short-answer | 14 / event | 28 | **Low-Medium:** Some students draft in offline notes; still high-signal when paired with short elapsed time. |
| `copy_cut_attempt` | Clipboard | Blocked `copy`/`cut`/`contextmenu` | 3 / event | 12 | **High on mobile:** Long-press selection can fire unintentionally; low weight. |
| `multi_tab` | Session | Duplicate attempt detected via `BroadcastChannel` / `localStorage` | 15 / event | 30 | **Low:** Accidental browser restore creates brief overlap; require >3s concurrent heartbeat. |
| `concurrent_device` | Session | Server session sees two distinct device hashes simultaneously | 35 / event | 70 | **Low:** Strongest automated indicator of link sharing. Triggers proctor alert immediately. |
| `devtools_heuristic` | Environment | Window outer/inner delta heuristic | 4 / event | 8 | **High (Unreliable):** Side-by-side browser panes, accessibility magnifiers, mobile keyboards. Treated as weak supporting signal only. |
| `clock_drift` | Integrity | Client clock diverges > 60s from server clock | 10 / event | 20 | **Medium:** Misconfigured device timezone/NTP; never used alone. |
| `offline_gap` | Network | Disconnect gap > 90s while timer runs | 6 / event | 18 | **High on unstable networks:** Common on cellular/campus Wi-Fi. Cross-checked against answered burst upon reconnect. |
| `typing_paste_ratio` | Behavior | Paste chars / total chars > 0.65 (statistics only, **NO keylogging**) | 18 | 18 | **Low:** Only evaluated on writing items ≥ 100 chars. |
| `response_timing_uniform` | Behavior | Abnormally low variance across fast MCQ answers (<2s avg) | 12 | 12 | **Medium:** Strong students know easy items fast; weighted low. |
| `cross_student_similarity` | Server Post-Hoc | Shingling/MinHash Jaccard ≥ 0.72 or identical wrong-answer correlation | 32 | 32 | **Low-Medium:** Computed asynchronously by worker behind `ISimilarityEngine` (Rust-replaceable). |
| `ios_screenshot` | OS (N/A) | **Not reliably detectable in mobile web browsers** | **0 (Disabled)** | 0 | **Infeasible:** Explicitly documented under §13 Honesty Clause. Do not fake detection. |

## 2. Scoring Formula (Explainable & Deterministic)

For an attempt $a$, with exam policy weights $W_s$, per-signal caps $C_s$, and optional mobile noise dampening factor $d_s$:

$$\text{Score}(a) = \min\left(100,\; \sum_{s \in \mathcal{S}_{\text{enabled}}} \min\left(C_s,\; \text{count}_s \cdot W_s \cdot d_s\right)\right)$$

**Default Policy Thresholds (configurable per exam):**
- `0 – 29`: **Low (Normal)** — No review required unless manually sampled.
- `30 – 59`: **Medium (Review Recommended)** — Appears in grader review queue with explainable breakdown.
- `60 – 100`: **High (Flagged for Integrity Case)** — Creates `integrity_cases` record in `flagged` state for human adjudication.

**Anti-False-Positive Guardrails:**
1. Mobile brief backgrounding (`< 1,500 ms`) emits telemetry as `notification_shade_transient` with weight `0`.
2. **No-single-signal-fail invariant:** Because `concurrent_device` is capped at `70` (even if repeated) and every other signal is capped `≤ 32`, no single client-side event can trigger a high-risk flag on its own (`max single non-device signal = 32 < 60`).
3. Every score stores a structured `breakdown[]` explaining *which* signal fired, *how many times*, *exact points added*, and *known false-positive caveats*.

## 3. Similarity Engine Port (Rust-Ready Isolation)

```ts
export interface SimilarityEngine {
  /** Compute pairwise writing & wrong-answer similarity for an exam cohort. */
  analyzeExamCohort(input: CohortSimilarityInput): Promise<CohortSimilarityReport>;
}
```
Implemented initially in pure TypeScript (5-gram word shingling + 64-perm MinHash + cosine vector check on answer error vectors) inside `packages/modules/telemetry-integrity/infrastructure/ts-similarity-engine.ts`, swappable for a native Rust N-API / sidecar worker without changing callers.
