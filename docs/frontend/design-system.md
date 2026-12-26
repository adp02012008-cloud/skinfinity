# Skinfinity — Shared Design System & Frontend Architecture (Phase 15)

## Provisional Brand Tokens

- Primary: `#4F46E5` (`--sk-primary`), Dark: `#3730A3`, Light: `#EEF2FF`
- Accent: `#F59E0B` (`--sk-accent`)
- Surfaces: `#F8FAFC` (`--sk-bg`), `#FFFFFF` (`--sk-surface`), `#E2E8F0` (`--sk-border`)
- Text: `#0F172A` (`--sk-text`), `#475569` (`--sk-text-secondary`)
- Semantic: Success `#15803D`, Warning `#B45309`, Danger `#B91C1C`, Info `#1D4ED8`

All tokens live in `apps/{buyer,seller,admin}/src/styles/index.css` (**zero paid fonts or templates**).

## Shared UI Components (`packages/ui`)

- `Button`, `Input` (`React.forwardRef` preserved), `Card`, `Badge`
- `LoadingSpinner`, `EmptyState`, `ErrorMessage`, `BackendStatusBadge`
- `FileUploader`, `StorageUsageIndicator`
- **Added in Phase 15 (`DesignPrimitives.tsx`):** `Skeleton`, `PageHeader`, `RouteErrorBoundary`, `NotificationList`

## Accessibility & Android (Capacitor) Readiness

- Global `:focus-visible` keyboard focus rings across all three portals.
- Global `@media (prefers-reduced-motion: reduce)` rule disabling unnecessary animations.
- `overflow-x: hidden` base rule preventing unintended mobile horizontal scrolling.
- `.safe-top` / `.safe-bottom` CSS utilities using `env(safe-area-inset-*)` for future Capacitor Android WebViews.
- `RouteErrorBoundary` wraps all three app routers so rendering errors degrade safely without exposing stack traces.

## Live Notification Centres

All three apps now connect `/notifications` to `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, and `POST /api/v1/notifications/read-all` (`IN_APP` only, `refetchInterval: 60_000`, `refetchIntervalInBackground: false`).

## Measured Production Bundle Sizes (Vite)

| App | JS (raw) | JS (gzip) | CSS (raw) | CSS (gzip) |
|---|---|---|---|---|
| **Sk infinity** (`apps/buyer`) | `450.93 kB` | `135.41 kB` | `22.93 kB` | `4.99 kB` |
| **Skinfinity Seller Centre** (`apps/seller`) | `437.02 kB` | `132.52 kB` | `19.15 kB` | `4.31 kB` |
| **Skinfinity Admin Portal** (`apps/admin`) | `441.25 kB` | `132.41 kB` | `19.44 kB` | `4.34 kB` |
