# Phase 0 — Performance Budget

> **Honesty Notice (§13):** All throughput, latency, CPU, and RAM numbers below are **engineering estimates** calculated from request modeling. They will NOT be treated as verified facts until measured by `k6` load tests in Phase 7 against the real Docker Compose stack.

## 1. Per-Student Request & Payload Budget (60-Minute Exam)

| Action | Count / Attempt | Payload (Compressed) | Notes |
|---|---|---|---|
| Personal link exchange + pre-check | 2 | ~2 KB | Runs T-30 to T-10 min |
| Exam bundle download (key-free) | 1 | 300 KB – 2 MB (Brotli) | Pre-cached in SW + IndexedDB before T=0 |
| Exam start (`POST /start`) | 1 | < 1 KB | Jittered 0–15 s window |
| Batched sync (autosave + telemetry + heartbeat) | 60 – 120 | < 5 KB typical (delta) | Every 30–60 s with **±25% random jitter** |
| Audio play logs (listening exam) | 0 – 4 | < 0.5 KB | Audio bytes served separately via MinIO Range |
| Pagehide beacon (`sendBeacon`) | 0 – 2 | < 2 KB | Compact JSON telemetry flush |
| Submit (`POST /submit`) | 1 (+ retries) | < 2 KB | Idempotent, queued via BullMQ |
| **Total HTTP requests / student / 60 min** | **65 – 130 (target ≤ 130)** | **< 2.5 MB excl. audio** | **No WebSockets, no continuous polling** |

## 2. Server Traffic Envelopes (Estimated)

| Scenario | 500 Concurrent (Target) | 800 Concurrent (Headroom) | Hard Target (500 VUs) |
|---|---|---|---|
| Pre-download window (20 min spread) | ~0.4–2 RPS (burst ~25) | ~0.7–3 RPS (burst ~40) | p95 < 500 ms |
| Exam start spike (60 s jittered) | 30 – 80 RPS | 50 – 125 RPS | p95 < 500 ms, err < 0.1% |
| Steady state (45 s avg sync ±25% jitter) | 10 – 20 RPS | 18 – 30 RPS | p95 < 250 ms |
| Submit spike (last 30 s rush) | 50 – 200 RPS | 80 – 320 RPS | p95 < 500 ms (202 queued) |

## 3. Database Write Budget (Per Attempt)

- Direct OLTP writes during exam: ~60–120 upsert deltas (`responses`) + 2 (`attempts` start/submit) = **~122 writes/attempt**.
- Telemetry writes: **0 direct synchronous writes on request path**. Buffered in Redis Stream (`stream:telemetry`) and batch-flushed via `INSERT ... VALUES (...), (...), (...)` every 3–5 s (~500 rows/query).
- Analytics & risk scoring: 0 writes during exam window (BullMQ workers throttled during scheduled exam peaks).

## 4. Container Memory & CPU Budget (4 vCPU / 8 GB RAM NVMe Host)

| Component | CPU Limit | RAM Reservation / Limit | Notes |
|---|---|---|---|
| Nginx Reverse Proxy | 0.50 vCPU | 128 / 256 MB | TLS 1.3, Brotli cache, rate limits |
| Exam API (Fastify) | 1.00 vCPU | 384 / 768 MB | Cluster/single tuned event loop |
| Admin API (Fastify) | 0.25 vCPU | 256 / 512 MB | Low RPS during exams |
| Telemetry Ingest (Fastify) | 0.25 vCPU | 128 / 256 MB | Write-only to Redis Stream |
| BullMQ Workers | 0.50 vCPU | 512 / 1,024 MB | Throttled concurrency during live exams |
| PostgreSQL 16 | 1.20 vCPU | 2,048 / 3,072 MB | `shared_buffers=1GB`, NVMe WAL |
| PgBouncer | 0.15 vCPU | 64 / 128 MB | Transaction pooling, max 40 DB conns |
| Redis 7 | 0.25 vCPU | 512 / 1,024 MB | AOF `everysec`, Streams MAXLEN trimmed |
| MinIO | 0.25 vCPU | 256 / 512 MB | Audio/images, Range requests |
| Prometheus + Grafana | 0.20 vCPU | 384 / 512 MB | Scrape every 15 s |
| **Total Headroom Check** | **4.55 burst / < 2.0 steady** | **~4.7 GB res / 8 GB host** | Target peak CPU < 50% at 500 VUs |

## 5. Verification Plan (`k6` in Phase 7)
1. `k6/scenarios/start-spike.js`: 500 VUs opening pre-downloaded attempts across 60 s jitter.
2. `k6/scenarios/steady-state.js`: 500 VUs syncing deltas + telemetry every 30–60 s (±25% jitter) for 15 min compressed.
3. `k6/scenarios/submit-spike.js`: 500 VUs submitting within 30 s; verify idempotency and zero lost submissions.
4. Repeat at 800 VUs to verify headroom ceiling and measure real p95/p99, DB CPU, and RSS memory.
