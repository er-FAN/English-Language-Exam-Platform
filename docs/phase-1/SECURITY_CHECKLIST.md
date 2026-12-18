# Phase 1 — Security Checklist

- [x] Non-root Docker containers (`user: 'node'`), internal-only network (`internal: true`), secrets mounted via Docker secrets (`/run/secrets/*`).
- [x] Nginx enforces TLS 1.3, HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict CSP, and per-IP rate/connection limits.
- [x] Least-privilege PostgreSQL roles created (`role_exam_api`, `role_admin_api`, `role_worker`) with `NOINHERIT`.
- [x] Row-Level Security enabled on `class_memberships` and `class_join_requests` scoped to transaction-local `app.current_user_id`.
- [x] `audit_logs` protected by `BEFORE UPDATE OR DELETE` trigger (`forbid_audit_mutation()`), `REVOKE UPDATE, DELETE` from `role_admin_api`, and SHA-256 hash chaining verified on demand.
- [x] Mandatory 2FA (RFC 6238 TOTP) enforced for every staff role in `checkAuthorization` / `assertAuthorized` (not only UI).
- [x] Constant-time TOTP comparison (`safeEqual`) prevents timing side-channel leaks.
- [x] Brute-force lockout triggers after 5 failed attempts for 15 minutes.
- [x] CSV export neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR).
- [x] Zero external CDN/Google Fonts dependency in `index.html`.
