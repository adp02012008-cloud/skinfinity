# Security Foundation

- **Helmet:** Enabled globally; CSP relaxed only in non-production for Swagger UI.
- **CORS:** Restricted to validated origins (`CORS_ALLOWED_ORIGINS` + `BUYER_WEB_URL`, `SELLER_WEB_URL`, `ADMIN_WEB_URL`) with `credentials: true` and `exposedHeaders: ['X-Request-ID']`. Never wildcard `*` with credentials.
- **Body Limits:** `express.json` and `express.urlencoded` limited to `MAX_REQUEST_BODY_MB` (default `1mb`). Separate GridFS limits apply in Phase 6.
- **Rate Limiting:** `@nestjs/throttler` (`RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`), no Redis required.
- **Auth Metadata Decorators:** `@Public()`, `@RequireRoles(...)`, `@RequirePermissions(...)` exist as metadata-only decorators for Phase 5. **No fake auth guard is registered.**
- **Cross-Origin Note (Phase 5):** Because Vercel frontend domains and Render API domain differ in production, cookie `SameSite`/`Domain` attributes vs. token transport must be carefully verified before deploying auth.
- **Request Logging:** Never logs `Authorization` headers, cookies, request bodies, passwords, or query strings.
