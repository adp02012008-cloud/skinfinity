# Rollback Runbook (Phase 17)

1. **Identify the last verified commit** from `git log --oneline` (e.g. `cd253f2`).
2. **Do NOT force push or rewrite `main` history.**
3. To roll back code safely, create a revert commit or redeploy the previous verified commit SHA in Vercel / Render:
   ```powershell
   git revert <bad-commit-sha>
   git push origin main
   ```
4. **Database safety:** Keep MongoDB schema changes backward-compatible. Never automatically drop collections, indexes, or financial ledger records.
5. **Kill switches:** If a payment or job issue occurs, set `ENABLE_LIVE_PAYMENTS=false`, `ENABLE_LIVE_SETTLEMENTS=false`, and pause affected admin actions via environment variables.
