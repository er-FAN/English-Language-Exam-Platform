-- Deterministic Phase 4 seed note (idempotent)
-- Actual student attempts, autosaves, and telemetry events are created dynamically
-- via the runner and ingest pipeline so bundle SHA-256 hashes and idempotency keys remain valid.
BEGIN;

INSERT INTO attempt_telemetry_events (attempt_id, event_type, occurred_at_server, payload_json)
SELECT
  '00000000-0000-4000-8000-000000004001'::uuid,
  'tab_switch',
  '2026-12-18T08:05:00Z'::timestamptz,
  '{"source":"visibilitychange","deviceClass":"desktop"}'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM attempt_telemetry_events
  WHERE attempt_id = '00000000-0000-4000-8000-000000004001'::uuid
    AND occurred_at_server = '2026-12-18T08:05:00Z'::timestamptz
);

COMMIT;
