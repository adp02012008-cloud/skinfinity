# Skinfinity Database Overview

- **Database Engine:** MongoDB (MongoDB Atlas Free Tier M0 for development)
- **ODM:** Mongoose inside `@marketplace/api` (`apps/api`)
- **Database Names:**
  - Development: `skinfinity_dev`
  - Testing: `skinfinity_test`
  - Future Production: `skinfinity_prod`
- **Collections:** 51 domain collections + GridFS internal collections (`skinfinity_files.files`, `skinfinity_files.chunks`)
- **Money Convention:** Integer **paise** (`₹100 = 10000 paise`). Commissions use integer **basis points** (`1000 bps = 10%`).
- **Time Convention:** BSON `Date` in UTC.
- **Security:** Only `apps/api` connects to MongoDB. No credentials exist in frontend apps.
