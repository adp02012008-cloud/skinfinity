# Skinfinity Staging Deployment URLs (Phase 18 — LIVE)

Verified: **2026-12-27** · Total cost: **₹0** (Free tiers — non-commercial staging/testing only)

| Application | Provider | Status | Live HTTPS URL | Security Headers Verified |
|---|---|---|---|---|
| **Buyer Website (`Sk infinity`)** | Vercel (Free) | **LIVE (`200 OK`)** | https://skinfinity-buyer.vercel.app | `X-Robots-Tag: noindex, nofollow` |
| **Seller Website (`Skinfinity Seller Centre`)** | Vercel (Free) | **LIVE (`200 OK`)** | https://skinfinity-seller.vercel.app | `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store` |
| **Admin Website (`Skinfinity Admin Portal`)** | Vercel (Free) | **LIVE (`200 OK`)** | https://skinfinity-admin.vercel.app | `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store` |
| **Shared NestJS API** | Render (Free) | **LIVE (`200 OK`)** | https://skinfinity-api-staging.onrender.com | `NODE_ENV=production`, `PAYMENT_MODE=sandbox`, live payments/simulator OFF |
| **API Health** | Render (Free) | **LIVE (`status: ok`)** | https://skinfinity-api-staging.onrender.com/api/v1/health | Verified |
| **API Readiness** | Render + Atlas | **LIVE (`database: connected`)** | https://skinfinity-api-staging.onrender.com/api/v1/health/ready | Connected to `skinfinity_staging` |

## Hosted Playwright & Accessibility Verification (`tests/hosted/hosted-staging.spec.ts`)
- **Result:** **3/3 PASSED** (`19.5s`)
- `HOSTED_BUYER_AXE: []` (**0 violations**)
- `HOSTED_SELLER_AXE: []` (**0 violations**)
- `HOSTED_ADMIN_AXE: []` (**0 violations**)
- Real screenshots saved (gitignored) in `test-results/hosted-screenshots/`.

## Final Manual Step to Lock CORS on Render
Open **Render → `skinfinity-api-staging` → Environment** and set:
- `BUYER_WEB_URL` = `https://skinfinity-buyer.vercel.app`
- `SELLER_WEB_URL` = `https://skinfinity-seller.vercel.app`
- `ADMIN_WEB_URL` = `https://skinfinity-admin.vercel.app`

Then click **Save Changes** (Render will redeploy automatically).

## Free Hosting Limitations
- Render Free web services spin down after inactivity (50s+ cold starts) and cannot guarantee continuous background job processing for commercial production.
- Vercel Hobby and MongoDB Atlas M0 are for **non-commercial development/testing**; review terms and upgrade before commercial launch.
- Do not collect real money, real refunds, real seller payouts, or real seller KYC documents on staging.
