# Project Progress

## Phase 1 — Software Installation and Account Creation
- **Status:** Environment verified (Windows 11, Node v20.18.0, pnpm 12.31.0, Git 2.51.0, VS Code 1.132.0).

## Phase 2 — Monorepo and Project Foundation
- **Status:** Completed and pushed (`39f4fa2`, `e9bb037` — Sk infinity).

## Phase 3 — MongoDB Database Design and Mongoose Implementation
- **Status:** Partially completed (`5bc8b7a` — 51 schemas + unit tests + docs pushed; live Atlas integration tests await `MONGODB_URI`).

## Phase 4 — NestJS Backend Foundation and API Architecture
- **Status:** Completed and pushed (`100dc4b` — Throttler, RequestId, RequestLogging, GlobalExceptionFilter, Pagination, e2e tests).

## Phase 5 — Authentication, Authorisation, RBAC and Security
- **Status:** **Partially completed** (backend auth services, RBAC guards, TOTP MFA, `pnpm admin:create`, buyer/seller/admin auth UIs, shared types/validation, and unit security tests implemented; **live MongoDB-backed auth integration tests remain blocked until `MONGODB_URI` & secrets are added to `apps/api/.env`**).
- **Implemented:**
  - Pure-WASM Argon2id (`hash-wasm`), CSPRNG opaque rotating refresh tokens (`HttpOnly` cookie, SHA-256 hash in MongoDB, reuse detection revoking token family).
  - Portal-scoped JWT access tokens (`15m` buyer/seller, `10m` admin, strict issuer/audience/typ).
  - Self-contained RFC 6238 TOTP MFA (`TotpService`) + local QR codes (`qrcode`) + AES-256-GCM encryption + single-use recovery codes.
  - Least-privilege RBAC matrix for all 12 roles + `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `SellerOwnershipGuard`.
  - Auth UIs across `apps/buyer`, `apps/seller`, and `apps/admin` with memory-only access tokens and protected routes.
  - Deferred honestly: real email/SMS delivery for password reset & email verification.
- **Pending user action:** Add `MONGODB_URI`, `JWT_ACCESS_SECRET` (32+ chars), and `MFA_ENCRYPTION_KEY` (16+ chars) in `apps/api/.env`, then run `pnpm admin:create`.

## Next Phase
- **Phase 6 — MongoDB GridFS File Storage System**
