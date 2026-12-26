# Changelog

All notable changes to the **Skinfinity** multi-vendor e-commerce marketplace are documented here.

## [0.1.0-alpha.1] - 2026-12-26

### Added
- **Phases 1–3**: `pnpm` + Turborepo monorepo (`apps/buyer`, `apps/seller`, `apps/admin`, `apps/api`, 5 shared workspace packages), 51 Mongoose schemas, MongoDB Atlas connectivity, indexes, and idempotent seed scripts.
- **Phases 4–6**: NestJS modular monolith REST API (`/api/v1`, Swagger `/api/docs`), Argon2id hashing, HS256 JWT + rotating refresh tokens, RFC 6238 Admin TOTP MFA, portal-scoped cookies, and MongoDB GridFS file storage with Sharp image processing.
- **Phases 7–9**: Seller onboarding/catalogue/listings/inventory, Admin moderation/approval/audit portal, Buyer storefront (`Sk infinity`) with best-offer selection, PIN serviceability, and wishlist persistence.
- **Phase 10**: Cart, atomic inventory reservations, checkout quotes, multi-seller order splitting, isolated cancellation, and dev-only payment simulator (`952bc34`).
- **Phase 11**: Payment provider abstraction, Razorpay Test Mode adapter, raw-body HMAC-SHA256 webhook verification, commission precedence, balanced double-entry ledger, refund limits, settlement holds, and reconciliation (`44f3cf1`).
- **Phase 12**: Seller-managed delivery, partial shipments, HTTPS tracking links, delivery proof association, buyer receipt confirmation, failed delivery/reattempt, and RTO initiation (`2f78124`).
- **Phase 13**: Item-level returns (write-skew protected), inspection & sellable-only restocking, support tickets with internal-note privacy, and dispute resolution (`3ff71e3`).
- **Phase 14**: MongoDB-backed job queue with lease fencing, exponential backoff with jitter, dead-letter queue, transactional outbox deduplication, cumulative partial refund rounding fix, and in-app notifications (`a068da3`).
- **Phase 15**: Shared design primitives (`Skeleton`, `PageHeader`, `RouteErrorBoundary`, `NotificationList`), provisional `--sk-*` CSS tokens, focus-visible rings, reduced-motion support, and live `/notifications` centres (`a2ed3fd`).
- **Phase 16**: Tracking URL credential phishing fix, environment security regression tests, route-level `React.lazy` + `Suspense` code splitting (~30% entry JS reduction across all 3 portals), and `overflow-x: clip` sticky-safe layouts (`cd253f2`).
- **Phase 17**: Final source-code audit, security remediation, Playwright/axe-core setup, GitHub Actions CI hardening, governance docs (`CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`), and Phase 18 pre-deployment guides.

### Known Pre-Launch Limitations
- Development budget is ₹0; live payments, real refunds, and real seller payouts are disabled.
- Email verification, password recovery, KYC envelope encryption, and malware scanning remain pending before commercial launch.
- Playwright browser testing, Node 24 LTS upgrade, and dependency upgrades are tracked in `docs/testing/release-readiness.md`.
