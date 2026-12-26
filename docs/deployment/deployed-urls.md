# Skinfinity Staging Deployment URLs & Status (Phase 18)

**No live external URLs are fabricated here.** Deploying to Vercel, Render, and MongoDB Atlas requires the repository owner's private cloud logins/tokens and staging secrets.

| Application | Provider | Config File | Status | Assigned HTTPS URL |
|---|---|---|---|---|
| **Buyer Website (`Sk infinity`)** | Vercel | `apps/buyer/vercel.json` | `CONFIG_READY — PENDING_MANUAL_DEPLOY` | _Not yet deployed_ |
| **Seller Website (`Skinfinity Seller Centre`)** | Vercel | `apps/seller/vercel.json` | `CONFIG_READY — PENDING_MANUAL_DEPLOY` | _Not yet deployed_ |
| **Admin Website (`Skinfinity Admin Portal`)** | Vercel | `apps/admin/vercel.json` | `CONFIG_READY — PENDING_MANUAL_DEPLOY` | _Not yet deployed_ |
| **Shared NestJS API** | Render (Blueprint) | `render.yaml` | `CONFIG_READY — PENDING_MANUAL_DEPLOY` | _Not yet deployed_ |
| **Database** | MongoDB Atlas M0 | `skinfinity_staging` | `PENDING_MANUAL_USER_CREATION` | _Private URI — never commit_ |

## Exact Manual Steps to Go Live on Free Test Tiers (₹0)

1. **MongoDB Atlas (`skinfinity_staging`):**
   - Create a least-privilege database user scoped only to `skinfinity_staging`.
   - Allow Render's documented outbound IP ranges in Atlas Network Access (avoid `0.0.0.0/0` where possible).
2. **Render (Backend API):**
   - Connect `https://github.com/adp02012008-cloud/skinfinity.git` (`main`) as a Blueprint using `render.yaml` (free tier).
   - Fill private env vars marked `sync: false` (`MONGODB_URI`, 32+ char `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MFA_ENCRYPTION_KEY`).
   - Confirm `GET https://<render-url>/api/v1/health` returns `200 OK`.
3. **Vercel (3 Independent Projects from the Same Repo):**
   - Create 3 projects pointing to `adp02012008-cloud/skinfinity` (`main`) with Root Directories `apps/buyer`, `apps/seller`, and `apps/admin`.
   - Set public env var `VITE_API_BASE_URL=https://<render-url>/api/v1` in each project.
   - Verify non-commercial Hobby plan eligibility before deploying.
4. **Lock CORS:**
   - Copy the 3 exact Vercel HTTPS URLs into `BUYER_WEB_URL`, `SELLER_WEB_URL`, and `ADMIN_WEB_URL` on Render and redeploy.
5. **Create Staging Admin Privately:**
   - Run `pnpm admin:create` against `skinfinity_staging` from your local terminal and enroll TOTP MFA.
