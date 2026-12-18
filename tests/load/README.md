# Lexicon Assess — k6 Load Testing

Models the three critical traffic phases on a single 4 vCPU / 8 GB RAM NVMe host:
1. **Start Spike**: 500 → 800 concurrent takers downloading key-free bundles in 60s.
2. **Steady State**: 45-second jittered autosave batches with idempotency keys.
3. **Submit Spike**: Synchronized exam completion wave.

## Thresholds (Pass/Fail)
- `http_req_duration`: `p(95) < 500 ms`, `p(99) < 1200 ms`
- `http_req_failed`: `< 0.001` (`< 0.1%` error rate)

## Execution (Staging VPS Only)
```bash
k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=500 tests/load/exam-500-to-800.js
k6 run -e BASE_URL=https://staging.example.edu -e TARGET_VUS=800 tests/load/exam-500-to-800.js
```

> **Note:** Measured results are pending execution against the target VPS Docker Compose deployment.
