# Backup and Recovery Plan (Phase 17)

## MongoDB Atlas Free Tier (M0) Limitations
- Atlas M0 free tier does **not** include automated point-in-time cloud backups.
- Before commercial launch, upgrade to a tier with managed backups and test restoration regularly.

## Manual Export Procedure (Non-Commercial Development)
1. Install MongoDB Database Tools (`mongodump` / `mongorestore`).
2. Run exports against `skinfinity_dev` or `skinfinity_staging` using a dedicated read-only user.
3. Store exported archives securely **outside** the Git repository and encrypt them at rest.
4. Back up GridFS collections (`skinfinity_files.files` and `skinfinity_files.chunks`) together with application collections so file references stay consistent.

## Financial Ledger Retention
- Never delete or overwrite ledger transactions during recovery.
- Verify ledger consistency after any restore using `pnpm finance:check`.
