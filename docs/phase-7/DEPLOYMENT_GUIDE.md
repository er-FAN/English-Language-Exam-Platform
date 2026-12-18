# Lexicon Assess — Production Deployment Guide (4 vCPU / 8 GB RAM NVMe)

## 1. Host Prerequisites
- Linux VPS: 4 vCPU, 8 GB RAM, 80+ GB NVMe SSD
- Docker Engine + Docker Compose v2
- DNS A/AAAA record pointing to host IP with TLS 1.3 certificate

## 2. Secrets & Environment (Never Commit Secrets)
1. Provision secrets via Docker secrets or a vault outside the repository.
2. Provide DB credentials (`POSTGRES_PASSWORD`), JWT/session signing keys, TOTP encryption key, and optional external AI provider API keys solely on backend worker containers.
3. Keep `role_exam_api` strictly scoped away from `answer_key`, `personal_exam_links`, `grading_rubric_scores`, and `ai_*` tables.

## 3. Launch Stack
```bash
docker compose -f infra/docker-compose.yml up -d
```
Apply ordered migrations (`0001` through `0007`) and run deterministic seeds only in non-production environments. Verify rollback scripts (`000*_down.sql`) on staging before major upgrades.

## 4. TLS, CSP & Hardening Checklist
- Enforce TLS 1.3, HSTS, strict CSP (`default-src 'self'`), and `X-Content-Type-Options: nosniff` in Nginx.
- Disable camera/microphone/display-capture via `Permissions-Policy`.
- Place PostgreSQL behind PgBouncer (`transaction` pooling mode).
- Rate-limit login, personal-link PIN entry, and autosave/telemetry ingest endpoints.

## 5. Observability & Alerts
- Mount `/infra/prometheus/alerts.yml` in Prometheus (`ExamApiHighLatencyP95`, `ExamApiHighErrorRate`, `PgBouncerPoolSaturation`, `AiProviderDegraded`).
- Import `/infra/grafana/lexicon-assess-dashboard.json` into Grafana.

## 6. Backups & PITR Restore Drills
- Schedule `/infra/scripts/backup_wal_restore_check.sh` daily (plus WAL archiving to encrypted off-host storage).
- Perform periodic restore tests into an isolated scratch DB and record actual RTO/RPO.

## 7. k6 Load Verification (500 → 800 Concurrent Takers)
```bash
k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=500 tests/load/exam-500-to-800.js
k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=800 tests/load/exam-500-to-800.js
```
Confirm `http_req_duration p(95) < 500 ms`, `p(99) < 1200 ms`, and `http_req_failed < 0.1%`.

## 8. Scale-Out Path (10,000+ Concurrent Takers)
1. Split Exam API, Admin API, Telemetry Ingest, and Workers onto separate nodes behind a load balancer.
2. Add read replicas for analytics/history views and move `attempt_telemetry_events` partitions older than 90 days to cold object storage.
3. Introduce Redis Cluster for distributed idempotency/session caches and CDN caching for signed immutable audio/image exam bundles.
