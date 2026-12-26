# Authentication, Authorisation & Admin MFA

- **Password hashing:** Pure-WASM Argon2id (`hash-wasm`), OWASP baseline (`memorySize: 19456`, `iterations: 2`, `parallelism: 1`), random 16-byte salt, standard PHC `$argon2id$v=19$...` string. Passphrase policy: min 15 chars, max 128 chars, rejects common weak passwords.
- **Access tokens:** HS256 JWT (`15m` buyer/seller, `10m` admin) with strict `issuer` (`skinfinity-api`), `audience` (`skinfinity-buyer|seller|admin`), and `typ: 'access'`. Kept strictly in frontend memory (never `localStorage`).
- **Refresh tokens:** 48-byte CSPRNG opaque tokens stored as SHA-256 hashes in MongoDB `sessions`, delivered via `HttpOnly` cookie (`skinfinity_rt`, path `/api/v1/auth`). Atomic rotation + reuse detection revokes the entire `tokenFamilyId` on replay.
- **Admin MFA:** Self-contained RFC 6238 TOTP (`TotpService`) with local QR code generation (`qrcode`), AES-256-GCM secret encryption (`MFA_ENCRYPTION_KEY`), `mfaLastUsedStep` replay prevention, and 8 single-use hashed recovery codes.
- **No paid services:** Password reset stores hashed single-use tokens in MongoDB and returns a generic response; no email/SMS provider is wired yet (deferred until commercial launch).
- **Initial Super Admin:** Created exclusively via `pnpm admin:create` (interactive, never hardcoded, never auto-promoted).
