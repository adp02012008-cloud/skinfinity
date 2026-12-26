# Skinfinity Defect & Risk Register (Phase 17)

Date: 2026-12-26

## Closed in Phase 17

| ID | Severity | Area | Description | Resolution |
|---|---|---|---|---|
| DEF-17-01 | Critical | Dependencies | `mongodb@6.20.0` critical SRV redirect + 2 other advisories. | Upgraded `mongoose` `8.24.15 → 9.13.6` (`mongodb@7.9.x`). Verified all 7 live Atlas integration suites (19/19 passed). |
| DEF-17-02 | High | Dependencies | `sharp@0.33.5` had 3 high libvips/libheif/librsvg advisories. | Upgraded `sharp` `0.33.5 → 0.35.6`. Verified `storage.spec.ts` (4/4 passed). |
| DEF-17-03 | Medium | Audit Logging | `AuditLog` schema lacked `metadata` field under `strict: true`, dropping audit metadata in commerce/finance/returns/shipping. | Added `metadata?: Record<string, unknown>` to `AuditLog` schema. |
| DEF-17-04 | Low | Lint Quality | 9 `react-refresh/only-export-components` warnings across buyer/seller/admin `router.tsx`. | Extracted `RouteFallback`, `LazyPage`, and `Protected*Route` into `RouteGuards.tsx` in each app (**0 errors, 0 warnings**). |
| DEF-17-05 | Medium | Tooling | `@playwright/test` and `@axe-core/playwright` were not installed. | Installed `@playwright/test@1.66.1`, `@axe-core/playwright@4.14.1`, and configured `playwright.config.ts` + `tests/e2e/smoke-and-a11y.spec.ts`. |

## Open Items (Honest Status)

| ID | Severity | Category | Description | Blocks |
|---|---|---|---|---|
| OPEN-01 | High | Dependencies | `zod@3.25.76` advisory `GHSA-mrhx-c7xc-m3w5` (requires major v3→v4 migration across 5 packages). | Commercial launch |
| OPEN-02 | Medium | Runtime | Local Node.js at `C:\Users\adp02\nodejs\node.exe` is `v20.18.0`; CI/repo target is Node `24` LTS. Manual Windows upgrade needed. | Non-commercial test deployment |
| OPEN-03 | High | Privacy / KYC | Private KYC documents in GridFS lack envelope encryption & malware scanning. Real KYC collection must remain disabled. | Commercial launch |
| OPEN-04 | Medium | Auth | Email verification and password recovery remain pending (`emailVerified: false`, no SMTP under ₹0 budget). | Commercial launch |
| OPEN-05 | Medium | Payments | Live Razorpay Test Mode (`rzp_test_`) credentials not configured; verified via simulator + HMAC unit tests only. | Commercial launch |
| OPEN-06 | Low | Jobs | Automatic continuous background worker loop requires an always-on host (not sleeping free-tier web service). | Commercial launch |
