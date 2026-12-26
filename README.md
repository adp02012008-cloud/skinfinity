# Marketplace Monorepo

A complete multi-vendor e-commerce marketplace built as a single `pnpm` + Turborepo monorepo with a **₹0 initial development budget**.

## Applications

| App | Package Name | Local URL | Purpose |
|---|---|---|---|
| Buyer Website (Sk infinity) | `@marketplace/buyer` | `http://localhost:5173` | Public storefront (later packaged as Android via Capacitor) |
| Seller Website | `@marketplace/seller` | `http://localhost:5174` | Seller business portal (later packaged as Android via Capacitor) |
| Admin Website | `@marketplace/admin` | `http://localhost:5175` | Marketplace administration portal (web only) |
| Backend API | `@marketplace/api` | `http://localhost:3000/api/v1` | Central NestJS REST API (Swagger at `/api/docs`) |

## Shared Packages

- `@marketplace/shared-types` — Shared TypeScript interfaces and API response types
- `@marketplace/api-client` — Fetch-based API client with configurable base URL
- `@marketplace/validation` — Shared Zod validation schemas
- `@marketplace/utilities` — INR (paise) currency formatting, date formatting, class helper
- `@marketplace/ui` — Shared React UI primitives (Button, Input, Card, Badge, Feedback)

## Technology Stack

- **Monorepo:** `pnpm` workspaces, Turborepo, TypeScript
- **Backend:** NestJS 11, REST API, Mongoose (wired in Phase 3), Swagger/OpenAPI, Helmet, Zod
- **Frontend:** React 18, Vite 6, Tailwind CSS 3, React Router, TanStack Query, Zustand, React Hook Form, Zod, Lucide React
- **Database (Phase 3):** MongoDB Atlas Free Tier (M0) + GridFS

## Prerequisites

- Node.js `>=20.0.0`
- `pnpm` `>=9.0.0`
- Git
- Visual Studio Code

## Setup

```powershell
pnpm install
```

Copy each `.env.example` to `.env`:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/buyer/.env.example apps/buyer/.env
Copy-Item apps/seller/.env.example apps/seller/.env
Copy-Item apps/admin/.env.example apps/admin/.env
```

## Development Commands

```powershell
pnpm dev          # Start all 4 applications together
pnpm dev:buyer    # Start Buyer website (port 5173)
pnpm dev:seller   # Start Seller website (port 5174)
pnpm dev:admin    # Start Admin website (port 5175)
pnpm dev:api      # Start NestJS API (port 3000)
```

## Verification Commands

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

## Health & Docs Endpoints

- Health check: `GET http://localhost:3000/api/v1/health`
- Swagger UI (development): `http://localhost:3000/api/docs`

## Deployment Architecture (Future — Phase 18)

Three independent Vercel projects connected to this single private GitHub repository:

| Project | Root Directory | Framework | Output Directory |
|---|---|---|---|
| `marketplace-buyer` | `apps/buyer` | Vite | `dist` |
| `marketplace-seller` | `apps/seller` | Vite | `dist` |
| `marketplace-admin` | `apps/admin` | Vite | `dist` |

The NestJS backend will be hosted separately (e.g. Render for testing) and connected to MongoDB Atlas.
