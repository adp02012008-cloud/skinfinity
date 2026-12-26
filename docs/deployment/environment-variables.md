# Skinfinity Environment Variable Inventory (Phase 17)

**Never commit real values or `.env` files to Git.** Only `.env.example` templates are tracked.

## Backend (`apps/api`)

| Variable | Required | Exposure | Purpose |
|---|---|---|---|
| `NODE_ENV` | Yes | Private | `development`, `test`, or `production` |
| `PORT` | Yes (default `3000`) | Private | Listening port (respects hosting-provided `PORT`) |
| `API_PREFIX` | No (default `api/v1`) | Private | Global REST API prefix |
| `MONGODB_URI` | Yes (in prod) | **Secret** | MongoDB Atlas connection string |
| `MONGODB_DATABASE` | Yes | Private | `skinfinity_dev`, `skinfinity_test`, or `skinfinity_staging` |
| `MONGODB_TEST_URI` | Tests only | **Secret** | Isolated test database connection string |
| `BUYER_WEB_URL` | Yes | Private | Exact buyer origin for CORS |
| `SELLER_WEB_URL` | Yes | Private | Exact seller origin for CORS |
| `ADMIN_WEB_URL` | Yes | Private | Exact admin origin for CORS |
| `CORS_ALLOWED_ORIGINS` | Optional | Private | Comma-separated extra exact origins (no `*` wildcard) |
| `JWT_ACCESS_SECRET` | Yes (≥32 chars in prod) | **Secret** | HS256 access token signing key |
| `JWT_REFRESH_SECRET` | Yes (≥32 chars in prod) | **Secret** | HS256 refresh token signing key |
| `MFA_ENCRYPTION_KEY` | Yes (for Admin MFA) | **Secret** | Encryption key for TOTP secrets |
| `AUTH_COOKIE_SECURE` | `true` in HTTPS | Private | Sets `Secure` attribute on cookies |
| `AUTH_COOKIE_SAME_SITE` | `lax` / `strict` / `none` | Private | Cookie `SameSite` policy (`none` requires `Secure`) |
| `PAYMENT_PROVIDER` | Default `simulated` | Private | `simulated` or `razorpay` |
| `PAYMENT_MODE` | Default `sandbox` | Private | `sandbox` or `live` (keep `sandbox` in test deploy) |
| `ENABLE_PAYMENT_SIMULATOR` | Default `false` | Private | **Blocked** in `NODE_ENV=production` |
| `ENABLE_LIVE_PAYMENTS` | Default `false` | Private | Keep `false` until commercial approval |
| `ENABLE_LIVE_SETTLEMENTS` | Default `false` | Private | Keep `false` until commercial approval |
| `ENABLE_SANDBOX_REFUNDS` | Default `false` | Private | Sandbox-only refund execution |
| `ENABLE_SANDBOX_TRANSFERS` | Default `false` | Private | Sandbox-only transfer execution |
| `RAZORPAY_KEY_ID` | Optional | Private | Must start with `rzp_test_` in sandbox mode |
| `RAZORPAY_KEY_SECRET` | Optional | **Secret** | Razorpay Test Mode secret |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | **Secret** | HMAC-SHA256 webhook verification secret |
| `SWAGGER_ENABLED` | Dev only | Private | Automatically disabled when `NODE_ENV=production` |

## Frontend Apps (`apps/buyer`, `apps/seller`, `apps/admin`)

Frontend `VITE_*` variables are **public** and bundled into client JS. Never place secrets, DB URIs, JWT keys, or gateway secrets in frontend env vars.

| Variable | App | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | All 3 | Public backend API base URL (e.g. `https://<api-host>/api/v1`) |
