# Backend Hosting Configuration (Phase 18 Prep)

## Proposed Non-Commercial Test Hosting (e.g. Render)
- **Repository:** `https://github.com/adp02012008-cloud/skinfinity.git` (`main`)
- **Root Directory:** repository root (monorepo)
- **Node.js Runtime:** `24` (see `.node-version` and `.nvmrc`)
- **Build Command:** `pnpm install --frozen-lockfile && pnpm --filter @marketplace/api... build`
- **Start Command:** `pnpm --filter @marketplace/api start` (`node dist/main.js`)
- **Health Check Path:** `/api/v1/health`

## Worker Hosting Reality
- Free-tier web services sleep after inactivity and **cannot** guarantee continuous background job execution or scheduled reconciliation.
- For **commercial launch**, run a dedicated always-on worker process or paid always-on instance.
- Keep `MONGODB_URI` pointing to `skinfinity_staging` (least-privilege user) and keep live payments/payouts disabled during Phase 18.
