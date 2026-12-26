# Project Progress

## Phase 1 — Software Installation and Account Creation
- **Status:** Environment verified (Windows 11, Node v20.18.0, npm 10.8.2, Git 2.51.0, VS Code 1.132.0, `pnpm` 12.31.0).
- **Pending user action:** Confirm MongoDB Compass installation and free accounts.

## Phase 2 — Monorepo and Project Foundation
- **Status:** Completed and pushed (`39f4fa2`, `e9bb037` — Sk infinity branding).

## Phase 3 — MongoDB Database Design and Mongoose Implementation
- **Status:** Partially completed (`5bc8b7a` — all 51 schemas, infrastructure, scripts, unit tests, docs pushed; live Atlas integration tests await `MONGODB_URI` / `MONGODB_TEST_URI` in `apps/api/.env`).

## Phase 4 — NestJS Backend Foundation and API Architecture
- **Status:** Implemented and verified locally.
- **Added:**
  - `@nestjs/throttler` in-process rate limiting (no Redis).
  - `RequestIdMiddleware` (`X-Request-ID`), `RequestLoggingInterceptor`, upgraded `GlobalExceptionFilter` (standard error envelope + Mongo duplicate key / CastError / ValidationError / ThrottlerException mapping).
  - `PaginationQueryDto`, `buildPaginationMeta`, `ParseObjectIdPipe`, `escapeRegex`, `buildSortSpec`, `ERROR_CODES`, metadata-only auth decorators (`@Public`, `@RequireRoles`, `@RequirePermissions`), typed `DomainEvent` interface.
  - Body size limits (`MAX_REQUEST_BODY_MB`), validated CORS allowlist (`resolveAllowedCorsOrigins`), `SWAGGER_ENABLED` flag.
  - `GET /api/v1/health/ready` returns HTTP `503` when DB is not connected.
  - Upgraded `@marketplace/shared-types` and `@marketplace/api-client` (timeouts, query encoding, error envelope parsing).
  - Unit tests (`common.spec.ts`) and Supertest e2e tests (`test/foundation.e2e-spec.ts`).
  - Architecture & API docs (`docs/architecture/backend-architecture.md`, `security-foundation.md`, `docs/api/conventions.md`, `roadmap.md`).
- **Blocked / Pending user action:**
  - Add MongoDB Atlas `MONGODB_URI` / `MONGODB_TEST_URI` to `apps/api/.env` for live DB checks and integration tests.

## Next Phase
- **Phase 5 — Authentication, Authorisation and Security**
