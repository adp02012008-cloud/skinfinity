# Skinfinity Frontend Route Audit (Phase 16)

Date: 2026-12-26

## Code Splitting & Error Boundary Status

All three frontend applications now use:
- Root `RouteErrorBoundary` from `@marketplace/ui`
- Route-level `React.lazy` + `Suspense` with accessible `Skeleton` fallback (`aria-busy="true"`)
- `overflow-x: clip` in `src/styles/index.css` to prevent horizontal scroll without breaking sticky elements

## Summary by Application

| App | Route Group | Status | Notes |
|---|---|---|---|
| **Buyer (`apps/buyer`, `:5173`)** | Home, Products, Search, Product Detail, Categories, Brands | Live & lazy-loaded | Connected to NestJS catalogue endpoints |
| Buyer | Cart, Checkout, Payment, Order Confirmation, Orders, Order Detail | Live & lazy-loaded | Protected by `ProtectedBuyerRoute` |
| Buyer | Tracking, Returns, Refunds, Support, Notifications | Live & lazy-loaded | Connected to Phases 12–15 APIs |
| Buyer | Login, Register | Live & lazy-loaded | Cookie/JWT auth |
| Buyer | Account Profile, Addresses, Security, Sessions | Placeholder shell | Intentionally lightweight; deepen before commercial launch |
| **Seller (`apps/seller`, `:5174`)** | Login, Register / Onboarding, Status pages | Live & lazy-loaded | Enforces `APPROVED` status gate |
| Seller | Dashboard, Products, Add Product, Listings, Inventory | Live / API-backed & lazy-loaded | Connected to Seller API |
| Seller | Orders (all/new/accepted/packing/cancelled/detail) | Live & lazy-loaded | Phase 10 seller order workflow |
| Seller | Shipments (all/failed/delivered/rto/detail) | Live & lazy-loaded | Phase 12 seller-managed delivery |
| Seller | Returns, Support, Notifications | Live & lazy-loaded | Phases 13–15 |
| Seller | Finance (earnings, commission, ledger, settlements) | Live & lazy-loaded | Phase 11 |
| Seller | Business Profile, Documents, Staff, Delivery Settings | API-connected section shells | Ready for richer inline forms |
| **Admin (`apps/admin`, `:5175`)** | Login (MFA required) | Live & lazy-loaded | Enforces `mfaVerified` gate |
| Admin | Dashboard | Live & lazy-loaded | Marketplace overview |
| Admin | Orders, Order Detail, Inventory Reservations | Live & lazy-loaded | Phase 10 |
| Admin | Delivery & Shipments | Live & lazy-loaded | Phase 12 |
| Admin | Returns, Support, Disputes | Live & lazy-loaded | Phase 13 |
| Admin | Commission Rules, Payments, Ledger, Settlements, Refunds, Reconciliation | Live & lazy-loaded | Phase 11 |
| Admin | System Jobs & Dead-Letter Queue, Notifications | Live & lazy-loaded | Phases 14–15 |
| Admin | Customers, Sellers, Products, Categories, Brands, Listings, Inventory, Reports, Storage, Audit Logs, Settings | Placeholder shells | Backend endpoints exist; expand admin tables in future UI pass |

## Playwright Browser Testing Status

Playwright (`@playwright/test`) and Chromium binaries are **not installed** in this environment (`PLAYWRIGHT_NOT_INSTALLED`). Therefore, automated Playwright desktop/mobile screenshot capture and `axe-core` scans were **not executed** in Phase 16.
