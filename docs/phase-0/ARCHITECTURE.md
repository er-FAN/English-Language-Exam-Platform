# Phase 0 — System Architecture Document

**Platform:** Lexicon Assess — Browser-Based English Language Exam Platform  
**Architecture Style:** Modular Monolith + Protected Edge + Asynchronous Worker Pipeline  
**Target Capacity (Stage 1):** 500 concurrent exam-takers (headroom to 800) on 1 × 4 vCPU / 8 GB RAM NVMe host  
**Scale-Out Horizon:** 10,000+ concurrent via horizontal API/Ingest scaling & read replicas

---

## 1. Design Decisions & Trade-Offs

We chose a **Modular Monolith with three isolated runtime entry points** (`exam-api`, `admin-api`, `telemetry-ingest`) plus a separate `workers` process backed by a single PostgreSQL cluster (via PgBouncer transaction mode), Redis, and MinIO. Compared to microservices, a modular monolith removes distributed transaction overhead, eliminates internal network latency on a 4 vCPU host, and keeps strict domain boundaries enforced by ESLint dependency rules and TypeScript module barrel exports. The trade-off is that all modules share one deployment artifact and database cluster until Stage 2/3, which we mitigate using separate least-privilege PostgreSQL roles (`role_exam_api`, `role_admin_api`, `role_worker`), Row-Level Security (RLS), and key-free SQL views for student-facing reads.

---

## 2. Component Topology

```mermaid
flowchart TB
  subgraph Clients["Browser Clients (Desktop & Mobile PWA)"]
    ST["Student SPA (Exam Runner + Pre-check)\nService Worker + IndexedDB (Dexie)"]
    AD["Admin / Grader SPA (Separate Chunk)\n2FA (TOTP / Passkey) Required"]
  end

  subgraph Edge["Protected Edge (Public Surface Only)"]
    NG["Nginx Reverse Proxy\nTLS 1.3 · HSTS · Rate Limit · Brotli · WAF rules"]
  end

  subgraph Internal["Docker Internal Network (No Public Ports)"]
    EX["Exam API (Fastify)\nrole_exam_api · Key-Free Views"]
    ADM["Admin API (Fastify)\nrole_admin_api · Subdomain + 2FA"]
    ING["Telemetry Ingest (Fastify)\nWrite-only · Rust-ready boundary"]
    WK["BullMQ Workers\nRisk · Similarity · Analytics · AI · Reports"]
    PGB["PgBouncer (Transaction Mode)"]
    PG[("PostgreSQL 16\nJSONB · Partitioned · RLS")]
    RD[("Redis 7\nSessions · Timers · Idempotency · Streams")]
    MO[("MinIO (Separate Origin)\nAudio & Images · Range Requests")]
    OBS["Prometheus + Grafana\nStructured Logs (Pino)"]
  end

  ST -- "https://exam.domain" --> NG
  AD -- "https://admin.domain" --> NG
  ST -- "https://media.domain (Range/Cached)" --> MO

  NG --> EX
  NG --> ADM
  NG --> ING

  EX --> PGB
  ADM --> PGB
  WK --> PGB
  PGB --> PG

  EX --> RD
  ADM --> RD
  ING -- "XADD stream:telemetry" --> RD
  RD -- "XREADGROUP / BullMQ" --> WK
  ADM --> MO
  WK --> MO

  EX -.-> OBS
  ADM -.-> OBS
  ING -.-> OBS
  WK -.-> OBS
```

---

## 3. Data-Flow: Pre-Download, Exam Execution & Resilient Submit

```mermaid
sequenceDiagram
  autonumber
  participant S as Student Browser (PWA + Dexie)
  participant E as Nginx Edge
  participant A as Exam API
  participant R as Redis
  participant P as PostgreSQL (via PgBouncer)
  participant W as BullMQ Worker

  Note over S,A: T-30 min to T-10 min (Pre-check Phase — defeats thundering herd)
  S->>E: POST /exam/v1/links/exchange {token, challenge}
  E->>A: Forward (rate-limited by IP + token hash)
  A->>P: Lookup sha256(token), validate window & device binding
  A->>R: Store session & active device lock
  A-->>S: HttpOnly+SameSite=Strict session cookie + signed bundle URL
  S->>E: GET /exam/v1/bundles/:attemptId (Brotli, HMAC-signed, key-free)
  A->>P: Read v_questions_student_safe (NO answer keys)
  A-->>S: 300 KB–2 MB bundle + server timestamp & HMAC
  S->>S: Cache bundle in Service Worker + IndexedDB

  Note over S,A: T=0 Exam Start (Jittered 0–15s)
  S->>A: POST /exam/v1/attempts/:id/start
  A->>R: Set server-authoritative deadline (TTL)
  A-->>S: {startedAt, deadlineAt, serverNow}

  Note over S,R: Steady State (Every 30–60s ±25% random jitter, ≤130 req/60m)
  S->>A: POST /exam/v1/attempts/:id/sync {seq, idempotencyKey, deltaAnswers, telemetryBatch}
  A->>R: Check idempotency key; XADD telemetry stream
  A->>P: Upsert response deltas (append-only versioned)
  A-->>S: {ackedSeq, serverNow, warnings[]}

  Note over S,W: Page Hide / Tab Close
  S-->>E: navigator.sendBeacon /ingest/v1/beacon (compact JSON)

  Note over S,W: Submit (Idempotent, Queued)
  S->>A: POST /exam/v1/attempts/:id/submit {idempotencyKey, finalSeq}
  A->>R: Validate server deadline + grace period (e.g., 30s)
  A->>R: Enqueue job: attempt.finalize
  A-->>S: 202 Accepted {submissionId, queuedAt}
  W->>P: Auto-grade deterministic items, freeze responses, compute usage history
  W->>R: Trigger async risk.score & similarity.check jobs
```

---

## 4. Telemetry & Async Processing Pipeline

```mermaid
flowchart LR
  C["Client Collector\n(Throttled listeners, relative ms timestamps,\nNO keylogging, NO camera/mic)"]
  B["Batched HTTP Payload\n(piggybacked on /sync or /ingest/v1/events)"]
  I["Telemetry Ingest\n(Fastify, Zod-lite, <5 ms target)"]
  RS[("Redis Stream\nstream:telemetry")]
  FL["Stream Consumer Worker\n(Batch flush every 3–5 s / 500 rows)"]
  PG[("PostgreSQL\nintegrity_events_YYYY_MM\n(Monthly Partitioned)")]
  RK["Risk Scoring Worker\n(Weighted explainable formula)"]
  SM["Similarity Worker\n(ISimilarityEngine interface:\nMinHash / Shingling / Cosine)"]
  DB[("risk_scores & integrity_cases\n(Human Review Queue)")]

  C --> B --> I --> RS --> FL --> PG
  PG --> RK --> DB
  PG --> SM --> DB
```

**Graceful Degradation:** If `telemetry-ingest`, Redis Streams, or any worker is degraded, the `exam-api` **does not fail** student sync/submit. Telemetry batches drop to a bounded retry queue inside IndexedDB (max 200 events / 256 KB ring buffer) and exam responses persist independently.

---

## 5. Module Boundaries (Strict Hexagonal Architecture)

Each domain module lives under `packages/modules/<module-name>/` with four internal layers:
`domain/` (pure TypeScript entities, value objects, invariants, zero infra imports) →
`application/` (use cases, ports/interfaces, DTO mapping) →
`infrastructure/` (Drizzle repositories, Redis/MinIO adapters) →
`transport/` (Fastify route plugins, Zod contracts).

| Module | Responsibility | Key Public Interfaces |
|---|---|---|
| `identity-access` | Auth, Argon2id, RBAC, 2FA (TOTP/Passkey), session & device checks | `AuthService`, `AuthorizationGuard`, `TotpVerifier` |
| `students-classes` | Student CRUD, CSV/XLSX import, classes, join codes, membership requests | `StudentService`, `ClassMembershipService` |
| `question-bank` | `QuestionTypeRegistry`, CRUD, versioning, media, QTI-lite import/export | `QuestionTypePlugin`, `QuestionBankService` |
| `exams` | Exam builder, sections, blueprints, schedules, policies, overrides | `ExamService`, `BlueprintSelector` |
| `assignments-links` | Assignments, 256-bit hashed personal links, PIN/birth-year challenge | `PersonalLinkService`, `TokenHasher` |
| `exam-runtime` | Key-free bundle signing, server timer, idempotent delta sync & submit | `BundleSigner`, `TimerPolicy`, `AttemptRuntimeService` |
| `telemetry-integrity` | Ingest consumer, signal normalization, risk scoring, similarity port | `RiskSignal`, `RiskScorer`, `SimilarityEngine` |
| `grading-review` | Manual grading queue, rubrics, double-marking, integrity case workflow | `GradingService`, `IntegrityCaseService` |
| `analytics` | Item stats (p-value, discrimination), student CEFR/skill aggregates | `ItemAnalyticsCalculator`, `AnalyticsQueryService` |
| `ai-agents` | Provider-agnostic adapter, PII scrubber, prompt templates, cost cap | `AiProvider`, `PiiRedactor`, `AgentRegistry` |
| `notifications` | In-app/email notification outbox (exam assigned, results, decisions) | `NotificationDispatcher` |
| `audit` | Append-only SHA-256 hash-chained audit trail | `AuditLogger`, `HashChainVerifier` |

Cross-module database imports are **forbidden** and enforced via ESLint `import/no-restricted-paths`.

---

## 6. PostgreSQL Role & Data-Access Isolation

| Role | Used By | Privileges |
|---|---|---|
| `role_migrator` | CI / Deploy Job only | DDL (`CREATE`, `ALTER`, `DROP`), migrations |
| `role_exam_api` | `exam-api` | `SELECT` on `v_questions_student_safe` ONLY (no access to `question_versions.answer_key`), `INSERT/UPDATE` on `attempts`/`responses` scoped by **RLS** (`app.current_user_id`), no access to `audit_logs` or `users.password_hash` |
| `role_admin_api` | `admin-api` | Full CRUD on operational tables, `INSERT`-only on `audit_logs` (no `UPDATE`/`DELETE`) |
| `role_worker` | `workers` | `INSERT` on `integrity_events`, `risk_scores`, `item_statistics`, `student_skill_stats`, `ai_jobs`; `SELECT` on grading keys for server-side auto-grading |

---

## 7. Scale-Out Path (Stages 1 → 3)

- **Stage 1 (Implemented first):** Single 4 vCPU / 8 GB RAM NVMe server via Docker Compose (Nginx, 1× `exam-api`, 1× `admin-api`, 1× `telemetry-ingest`, 1× `workers`, PostgreSQL + PgBouncer, Redis, MinIO, Prometheus/Grafana). Target: 500–800 concurrent.
- **Stage 2 (1,500–3,500 concurrent):** Dedicated managed/separate PostgreSQL + 1 read replica for reports/analytics; separate Redis instance; 2× `exam-api` containers behind Nginx upstream.
- **Stage 3 (10,000+ concurrent):** L4/L7 load balancer, horizontally autoscaled `exam-api`, Rust rewrite of `telemetry-ingest` (drop-in over identical Zod/JSON contract & Redis Stream schema), CDN serving signed immutable exam bundles & audio ranges.
