# Architecture Overview

## Monorepo Layout

All applications and reusable libraries live in one `pnpm` + Turborepo monorepo (`marketplace`).

```text
apps/buyer   (React + Vite, :5173) ─┐
apps/seller  (React + Vite, :5174) ─┼── HTTP /api/v1 ──► apps/api (NestJS, :3000) ──► MongoDB Atlas (Phase 3)
apps/admin   (React + Vite, :5175) ─┘
```

## Shared Packages

- `@marketplace/shared-types`: pure TypeScript types (safe for both Node and browser).
- `@marketplace/api-client`: Fetch wrapper configured per app via `VITE_API_BASE_URL`.
- `@marketplace/validation`: shared Zod schemas.
- `@marketplace/utilities`: pure formatting/helper utilities (including integer-paise INR formatting).
- `@marketplace/ui`: shared React components styled with Tailwind CSS.

## Minimum-Cost Strategy (₹0 Initial Development)

- No Redis, BullMQ, Amazon S3, paid SMS/OTP, paid email, or Kubernetes.
- MongoDB Atlas M0 free tier will store relational data, images/documents (GridFS), sessions, notifications, and background job records.
- Only `apps/api` connects to MongoDB. Frontends never receive database credentials or backend secrets.

## Future Android Strategy (Phase 19)

`apps/buyer` and `apps/seller` are built responsive and decoupled so they can be packaged as Android apps with Capacitor without rewriting the UI. `apps/admin` remains web-only.
