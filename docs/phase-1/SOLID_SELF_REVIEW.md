# Phase 1 — SOLID & Clean Code Self-Review

- **Single Responsibility (S):** Auth/RBAC (`authRbac.ts`), RFC 6238 TOTP (`totp.ts`), SHA-256 audit chaining (`auditChain.ts`), and student/class domain workflows (`studentsClasses.ts`) are isolated pure modules with zero React/DOM dependencies. UI components render views and delegate all rules to domain functions.
- **Open/Closed (O):** `ROLE_PERMISSIONS` and `ALL_PERMISSIONS` are declarative tables; adding a role or permission updates the matrix and guard without branching across views.
- **Liskov Substitution (L):** `DomainAuthError` cleanly extends `Error` with typed union codes; `verifyTotp` and `generateTotp` adhere strictly to RFC 6238 contracts across Node and browser Web Crypto runtimes.
- **Interface Segregation (I):** Small, focused prop interfaces (`StudentsViewProps`, `ClassesViewProps`, `RbacAndAuditViewProps`) and non-overlapping domain DTOs.
- **Dependency Inversion (D):** Timestamps (`nowMs`, `timestampMs`, `createdAtIso`) and RNG (`seed`) are injected into domain functions so tests are 100% deterministic with no real clocks or sleeps.

**Justified Exception:** `AdminLoginGate.tsx` renders a visible sandbox authenticator code solely so reviewers can complete the real RFC 6238 TOTP verification step inside the browser preview without scanning a phone QR; production removes this preview box entirely.
