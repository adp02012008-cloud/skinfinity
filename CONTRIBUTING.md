# Contributing to Skinfinity

Thank you for contributing to the **Skinfinity** multi-vendor e-commerce marketplace monorepo (`Sk infinity` buyer storefront, `Skinfinity Seller Centre`, `Skinfinity Admin Portal`, and central NestJS API).

## Development Workflow

1. Use the existing repository and keep all apps inside the single `pnpm` + Turborepo monorepo.
2. Create a short-lived feature/fix branch from `main` (e.g. `feat/buyer-address-form`, `fix/tracking-url-validation`).
3. Keep commits clear and focused using conventional prefixes (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
4. Never force push to `main` or commit unrelated user modifications.

## Required Checks Before Opening a Pull Request

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @marketplace/api test:e2e
```

## Database & Security Precautions

- **Never commit** `.env` files, MongoDB URIs, JWT secrets, MFA encryption keys, payment gateway secrets, or recovery codes.
- Always run live database integration tests against the isolated **`skinfinity_test`** database (`pnpm --filter @marketplace/api test:live`).
- Never run destructive tests against `skinfinity_dev`, staging, or production databases.
- Maintain integer-paise arithmetic for all monetary values and keep live payments/payouts disabled during development.
