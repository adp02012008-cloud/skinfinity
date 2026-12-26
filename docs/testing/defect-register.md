# Skinfinity Defect & Risk Register (Phase 16)

Date: 2026-12-26

## Closed in Phase 16

| ID | Severity | Area | Description | Resolution |
|---|---|---|---|---|
| DEF-16-01 | Medium | Shipping Security | `isSafeTrackingUrl()` allowed HTTPS URLs with embedded credentials (`https://trusted.example@evil.example`). | Rejected any URL with `username` or `password` in `apps/api/src/modules/shipping/shipping-rules.ts`; added unit tests in `shipping.spec.ts`. |
| DEF-16-02 | Medium | Frontend Performance | Buyer, Seller, and Admin routers eagerly imported all route pages into a single JS bundle. | Converted non-index/protected routes to `React.lazy` + `Suspense` with `Skeleton` fallback across all 3 apps. |
| DEF-16-03 | Low | Frontend CSS | Global `overflow-x: hidden` on `html, body` can interfere with `position: sticky` layouts. | Replaced with `overflow-x: clip` in `apps/{buyer,seller,admin}/src/styles/index.css`. |
| DEF-16-04 | Medium | Security Regression Coverage | Environment safety guards (`ENABLE_PAYMENT_SIMULATOR`, `rzp_test_` enforcement, CORS wildcards) had no dedicated unit spec. | Added `apps/api/src/config/security-hardening.spec.ts` (5 assertions). |

## Open Items (Honest Status)

| ID | Severity | Category | Description | Blocks |
|---|---|---|---|---|
| OPEN-01 | High | Dependencies | `mongodb@6.20.0` (`GHSA-qmhq-mh7j-xr7c`, `GHSA-77w5-j825-v4qm`, `GHSA-c5cf-gf4q-92vj`) and `sharp@0.33.5` (3 high libvips/libheif/librsvg advisories). | Commercial launch |
| OPEN-02 | Medium | Dependencies | `zod` 3.x advisory `GHSA-mrhx-c7xc-m3w5` (requires major v4 upgrade). | Commercial launch |
| OPEN-03 | Medium | Runtime | Local Node.js is `v20.18.0`; upgrade to Node.js 24 LTS recommended. | Non-commercial test deployment |
| OPEN-04 | High | Privacy / KYC | Private KYC documents in GridFS lack envelope encryption & malware scanning. Do **not** upload real seller identity documents. | Commercial launch |
| OPEN-05 | Medium | Auth | Email verification and password recovery remain pending (`emailVerified: false`, no SMTP under ₹0 budget). | Commercial launch |
| OPEN-06 | Medium | Testing | Playwright & Chromium binaries are not installed in this environment; automated browser screenshots & axe-core scans were not executed. | Non-commercial test deployment |
| OPEN-07 | Medium | Payments | Live Razorpay Test Mode (`rzp_test_`) credentials not configured; payment flows verified with simulator + HMAC unit tests only. | Commercial launch |
| OPEN-08 | Low | Jobs | Phase 14 implements atomic MongoDB job queue, outbox, leases, and Admin API, but does not auto-poll in the API process without an explicit worker invocation. | Non-commercial test deployment |
| OPEN-09 | Low | Shipping | Phase 12 RTO receipt & inspection endpoint (`confirm-rto-receipt`) flagged for future enhancement. | Post-MVP |
| OPEN-10 | Low | Frontend UX | Some Buyer `/account/*`, Seller `/business/*`, and Admin management pages remain lightweight API-connected views/placeholders ready for deeper forms. | Post-MVP / Phase 17+ |
