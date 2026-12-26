# Skinfinity Dependency & Runtime Security Audit (Phase 16)

Date: 2026-12-26
Command: `pnpm audit --prod`
Budget constraint: ₹0 (no paid security/scanning tools)

## 1. Runtime Environment

| Component | Current | Recommended | Status |
|---|---|---|---|
| Node.js | `v20.18.0` | Node.js 24 LTS | Upgrade recommended before non-commercial test deployment |
| pnpm | `12.31.0` | `>=9.0.0` | OK |
| MongoDB driver | `mongodb@6.20.0` (via `mongoose@8.24.15`) | `>=6.22.0` / `>=7.9.0` | Action required (see below) |
| Sharp | `sharp@0.33.5` | `>=0.35.5` | Action required (see below) |
| Zod | `zod@3.24.x` (workspace packages) | `>=4.6.6` (major upgrade) | Tracked — major migration required |

## 2. Production Advisories (`pnpm audit --prod` — 7 total: 1 critical, 5 high, 1 moderate)

| Severity | Package | Advisory | Installed | Patched | Applicability & Mitigation |
|---|---|---|---|---|---|
| Critical | `mongodb` | `GHSA-qmhq-mh7j-xr7c` — SRV validation redirect outside expected domain | `6.20.0` | `>=7.8.0` | **Applicable** when using `mongodb+srv://` URIs (MongoDB Atlas). Requires upgrading `mongoose` / `mongodb` driver once `@nestjs/mongoose` supports driver 7.x. |
| High | `mongodb` | `GHSA-77w5-j825-v4qm` — timeout can expose other users' database replies | `6.20.0` | `>=6.22.0` | **Applicable** in high-concurrency production traffic. Candidate for near-term `mongoose` 8.x patch upgrade. |
| Moderate | `mongodb` | `GHSA-c5cf-gf4q-92vj` — OIDC `ENVIRONMENT` confusion bypasses `ALLOWED_HOSTS` | `6.20.0` | `>=7.9.0` | **Low immediate risk** (we use SCRAM username/password over TLS, not OIDC), but still upgrade before commercial launch. |
| High | `sharp` | `GHSA-f88m-g3jw-g9cj` — libvips CVEs (`CVE-2026-33327`, `CVE-2026-33328`, `CVE-2026-35590`, `CVE-2026-35591`) | `0.33.5` | `>=0.35.0` | **Applicable** because server-side image uploads are processed by Sharp. Upgrade to `sharp >= 0.35.5` before public image uploads. |
| High | `sharp` | `GHSA-rgj7-g3m4-5g8c` — libheif vulnerabilities | `0.33.5` | `>=0.35.4` | **Applicable** (mitigated partially because `FileValidationService` restricts allowed magic bytes to JPEG/PNG/WebP/PDF, blocking HEIF). |
| High | `sharp` | `GHSA-wq5f-xc86-pv6w` — librsvg `CVE-2026-96889` | `0.33.5` | `>=0.35.5` | **Partially mitigated** (SVG uploads are rejected by `FileValidationService`), still upgrade Sharp before public launch. |
| High | `zod` | `GHSA-mrhx-c7xc-m3w5` — memory exhaustion on oversized constrained collections | `3.x` | `>=4.6.6` | **Partially mitigated** by Express `MAX_REQUEST_BODY_MB=1` and bounded array limits in DTOs/schemas. Major v3→v4 migration deferred to a dedicated upgrade PR. |

## 3. Hardening Applied in Phase 16

1. **Tracking URL credential phishing fix:** `isSafeTrackingUrl()` in `apps/api/src/modules/shipping/shipping-rules.ts` now rejects URLs with embedded credentials (`parsed.username` or `parsed.password`).
2. **Environment safety regression tests:** Added `apps/api/src/config/security-hardening.spec.ts` verifying:
   - `ENABLE_PAYMENT_SIMULATOR=true` throws in `NODE_ENV=production`
   - Weak JWT secrets and missing `MONGODB_URI` throw in `NODE_ENV=production`
   - Live Razorpay keys (`rzp_live_*`) throw in `PAYMENT_MODE=sandbox`
   - `ENABLE_LIVE_PAYMENTS=true` throws unless `PAYMENT_MODE=live`
   - CORS origin resolution never injects `*` wildcard

## 4. Open Security Blockers Before Commercial Launch

- Upgrade Node.js from `v20.18.0` to **Node.js 24 LTS** (or current supported LTS).
- Upgrade `sharp` to `>=0.35.5` and re-run `storage.spec.ts` + live GridFS tests.
- Upgrade `mongoose` / `mongodb` driver once compatible patched releases are verified (`>=6.22.0` / `>=7.9.0`).
- Plan `zod` v3 → v4 migration across `packages/validation` and `apps/api`.
- Implement envelope encryption for private KYC documents in GridFS.
- Integrate local/open-source malware scanning (e.g., ClamAV in a future worker environment) before accepting real seller identity documents.
- Add real email verification and password recovery once an email provider is approved.
