# Skinfinity Deployment Architecture (Phase 17 Prep)

```text
One GitHub Repository (adp02012008-cloud/skinfinity, main)
        ├── Vercel Project 1: apps/buyer  (Sk infinity)
        ├── Vercel Project 2: apps/seller (Skinfinity Seller Centre)
        ├── Vercel Project 3: apps/admin  (Skinfinity Admin Portal)
        └── Backend Service:  apps/api    (NestJS REST API + optional worker)
                                  │
                                  ▼
                         MongoDB Atlas Cluster
                         (skinfinity_staging / future skinfinity_prod)
                         + GridFS (skinfinity_files)
```

## Key Architectural Rules
- Maintain a single monorepo; do not split into separate repositories.
- Only the backend (`apps/api`) connects directly to MongoDB.
- Keep `PAYMENT_MODE=sandbox` and `ENABLE_LIVE_PAYMENTS=false` during test deployment.
- Free-tier hosting plans (Vercel Hobby, Render Free, MongoDB Atlas M0) are suitable for **non-commercial testing**, not guaranteed for commercial production traffic or SLA.
- Review terms of service, sleeping-worker limits, and costs before commercial launch.
