# Vercel Frontend Configuration (Phase 18 Prep)

All three frontend websites deploy from the **single** GitHub repository (`adp02012008-cloud/skinfinity`, branch `main`).

| Project | Root Directory | Framework | Build Command | Output Dir | Public Env Var |
|---|---|---|---|---|---|
| `skinfinity-buyer` | `apps/buyer` | Vite | `pnpm --filter @marketplace/buyer... build` | `dist` | `VITE_API_BASE_URL` |
| `skinfinity-seller` | `apps/seller` | Vite | `pnpm --filter @marketplace/seller... build` | `dist` | `VITE_API_BASE_URL` |
| `skinfinity-admin` | `apps/admin` | Vite | `pnpm --filter @marketplace/admin... build` | `dist` | `VITE_API_BASE_URL` |

## SPA Routing Rewrites
Add `vercel.json` in each app directory during Phase 18 (or verify existing rewrite rules) so React Router paths (`/product/:slug`, `/account/orders`, `/shipments`, `/finance/ledger`, `/system/jobs`) resolve to `/index.html` without intercepting API calls.

## Important Hosting Notes
- Free hobby plans are for **non-commercial testing** only. Verify commercial terms before launch.
- Do not add custom domains until commercial launch approval.
