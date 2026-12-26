# Seed Data, Backup & Storage Management

## Seed Data (`pnpm db:seed`)
- Idempotent upsert-based seeds for: 10 permissions, 12 system roles, 4 sample categories, 1 fictional brand, and 3 non-secret marketplace settings.
- Refuses to execute when `NODE_ENV=production`.
- Never overwrites existing records or drops collections.

## Backup & Recovery
- MongoDB Atlas M0 free tier does not include automated continuous backups/point-in-time recovery. Before commercial launch (Phase 21), export scheduled backups (`mongodump`) or evaluate paid Atlas tiers only when justified by revenue/risk.

## Storage Management
- Configurable warning thresholds in `apps/api/.env`:
  - `60%`: Informational warning (`INFO`)
  - `80%`: High warning (`HIGH`)
  - `90%`: Critical warning (`CRITICAL`)
- Prioritise image compression, upload limits (`2 MB` images / `5 MB` docs), deduplication, and orphaned file cleanup before considering paid storage.
