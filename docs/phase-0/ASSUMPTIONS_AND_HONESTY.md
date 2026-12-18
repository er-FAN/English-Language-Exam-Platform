# Phase 0 — Explicit Assumptions & Honesty Clause Disclosures

## 1. Explicit Engineering Assumptions (No Blocking Clarifications Needed)

1. **Hosting & Domain:** Self-hosted Linux host (4 vCPU / 8 GB RAM NVMe) running Docker Engine with DNS records for `exam.<domain>`, `admin.<domain>`, and `media.<domain>` pointing to Nginx.
2. **Authentication & 2FA:** Admin/grader accounts authenticate with Argon2id password + mandatory TOTP (Passkey/WebAuthn supported as an additional factor). Students authenticate either via email/phone + password or passwordless personal exam link + PIN/birth-year challenge.
3. **Grace Period & Clock Tolerance:** Default submit grace period after server `deadline_at` is `30 seconds` (configurable per exam) to absorb transient mobile reconnects.
4. **Data Retention:** Hot telemetry & response partitions stay in primary PostgreSQL for 6 months, then export encrypted to MinIO cold storage.
5. **AI Provider:** Default adapter interface supports both cloud APIs and OpenAI-compatible self-hosted local inference endpoints (e.g., vLLM / Ollama) so restricted networks are never locked out.
6. **Self-Hosted Fonts:** Production builds bundle `Vazirmatn` (and `Plus Jakarta Sans`) locally as WOFF2 assets with zero Google Fonts / external CDN requests.

## 2. Browser Feasibility & Honesty Clause (§13)

| Requirement / Threat | Feasibility in Browser | Honest Risk Assessment | Recommended Alternative |
|---|---|---|---|
| **iOS / Mobile Screenshot Detection** | **Infeasible** | iOS Safari & Chrome on Android do not expose reliable screenshot events to web pages. | Do **not** claim screenshot detection works. Rely on per-student seeded randomization, short timers, and post-hoc similarity checks. |
| **DevTools Detection** | **Unreliable** | Outer/inner viewport deltas trigger false positives on split-screen, zoom, accessibility tools, and mobile keyboards, and are trivially bypassed by detached DevTools. | Keep as **low-weight supporting signal** (default weight `4`, cap `8`). Never penalize alone. |
| **Preventing a Second Physical Device** | **Impossible without camera/OS kiosk** | A student can place a phone/laptop next to the exam screen; browsers cannot detect another device. | Use question/option randomization, cross-exam cooldown, tight section pacing, optional randomized question variants (A/B/C), and cross-student similarity analysis. |
| **Preventing Virtual Machines / Screen Sharing** | **Infeasible in browser** | Browsers intentionally sandbox hardware/OS introspection. | Accept the constraint honestly; focus on assessment design (higher-order prompts, writing style history, randomized parameters) and human review. |
| **Exact Typing Forensics vs. Privacy** | **Feasible via statistics only** | Keylogging raw keystrokes violates privacy minimization. | Collect only aggregated timing stats (avg inter-key interval, burstiness, backspace ratio, paste ratio). |
| **Performance Figures Before Load Tests** | **Estimated** | Calculated analytically from sync intervals and payload sizes. | Report as *Estimated* until measured by `k6` in Phase 7 (500 → 800 VUs). |

## 3. Delivery Plan Gates (Phase 0 → Phase 7)

- **Phase 0 (Current — Stop & Await "continue"):** Architecture, diagrams, ERD, API list, risk scoring, repetition control, performance budget, STRIDE threat model, tooling/CI, assumptions & honesty disclosures.
- **Phase 1:** Monorepo scaffold, Docker Compose, CI, Auth/RBAC + 2FA, Student & Class management, Admin shell, i18n/RTL + self-hosted Vazirmatn.
- **Phase 2:** Question bank + all 12 question types (plugin registry, authoring, rendering, auto-grading) + MinIO media.
- **Phase 3:** Exam builder, blueprints, assignments, repetition-control engine, 256-bit hashed personal links.
- **Phase 4:** Exam runner (PWA, SW+IndexedDB pre-download, offline sync, server timer) + Telemetry collector + Ingest pipeline.
- **Phase 5:** Risk scoring workers, MinHash/shingling similarity jobs, integrity case workflow, manual grading center.
- **Phase 6:** Student/class/item analytics, usage history, student results & progress area.
- **Phase 7:** AI agent layer (adapter + PII scrubber + prompt guard), security hardening, k6 load tests (500 → 800 VUs), Prometheus/Grafana dashboards, deployment guide.
