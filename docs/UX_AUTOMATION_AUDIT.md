# Skinfinity — UX & Automation Audit (Phase 19.8B.5)

**Permanent principle:** *"The system handles complexity. The user performs only necessary actions."*

**Standards document:** [UX_AND_AUTOMATION_STANDARDS.md](UX_AND_AUTOMATION_STANDARDS.md)

## 1. Manual Inputs & Technical Friction Removed

| Area | Before | After (Phase 19.8B.5) |
| --- | --- | --- |
| Seller — Add New Product (Simple) | Required manual `Seller SKU` input + `Auto-generate SKU` button | Removed. Displays read-only `"SKU will be assigned automatically."`; server generates globally unique atomic SKU |
| Seller — Add New Product (Variants) | Editable `Seller SKU` text box in every variant row | Removed. Shows `"Auto-assigned"`; server generates a unique SKU per enabled variant |
| Seller — Sell Existing Catalogue Product | Required manual `Seller SKU` input | Removed. Displays `"SKU will be assigned automatically."` |
| Seller — Legacy Product `ConfigureListingCard` | Required manual `Seller SKU` input + `Auto-generate` button | Removed. Displays `"SKU will be assigned automatically."` |
| Seller — Edit Draft / Rejected Product | Editable `Seller SKU` input | Strictly read-only (`Seller SKU (Auto-assigned)`); `PATCH /seller/products/:id/unified` ignores any client SKU |
| Seller — Review & Submit Summary | Displayed client-guessed SKU preview | Shows `"Assigned automatically"` before creation |
| Seller — All Products / Listings / Inventory / Orders | Read-only display | Preserved as read-only, searchable/viewable SKU references |

## 2. Automated Backend Operations

- **Atomic Seller SKU Generation (`SkuGeneratorService`)**:
  - Uses MongoDB `counters` collection document `{ _id: 'seller_sku_seq' }` with atomic `$inc: { seq: 1 }`, `upsert: true`, `returnDocument: 'after'`.
  - Produces globally unique, readable, immutable SKUs (`formatReadableSku`) derived from category/variant abbreviations + monotonically increasing sequence number.
  - Enforced server-side in `createUnifiedProduct` and `createListing`; any client-supplied `sellerSku` is ignored.
  - `updateUnifiedProduct` preserves existing `sellerSku` values strictly unchanged.
  - Unit-tested in `apps/api/src/modules/sellers/sellers.spec.ts` (`deriveCategoryCode`, `abbreviateSegment` with Unicode/symbols, simple and variant formatting).
- **Previous automation already active (Phases 19.7B–19.8B.4)**:
  - Automatic product-slug generation, category/brand dropdowns (zero raw MongoDB IDs required).
  - Automatic discount percentage calculation from MRP and Selling Price.
  - Automatic single-flight `401` token refresh across Buyer, Seller, and Admin (`packages/api-client`).
  - Automatic status-based Seller login redirect (`resolveSellerLandingPath`).
  - Seller-scoped `sessionStorage` draft recovery in `UnifiedProductWizard`.
  - Variant combination generator with category presets and bulk apply.
  - Automatic safe image slot validation (max 5 unique images, duplicate detection, reference-guarded deletion).
  - Moderated `ProductRevision` workflow preserving live approved products until Admin approval.

## 3. Read-Only Legacy SKU Compatibility Check (`skinfinity_staging`)

Verified read-only on `skinfinity_staging` (zero records modified):

| Legacy `sellerSku` | Status | Product ID | Variant ID | Collision? |
| --- | --- | --- | --- | --- |
| `DE-WB-001` | `DRAFT` | `6b37b3fb2bd0cfbc789a2440` (`Demo Stainless Steel Water Bottle`) | none | No |
| `JJJJ-01` | `DRAFT` | `6b37b49e2bd0cfbc789a2449` (`jjjj`) | none | No |

- Total `seller_listings`: **2** · Duplicate SKUs: **0**.
- `counters.seller_sku_seq`: not yet created (auto-initializes atomically on first backend-generated SKU).
- Existing legacy SKU format (`DE-WB-001`, `JJJJ-01`) cannot collide with the new sequence-based SKU format.
- `Demo Wireless Headphones` (`6b37674fd0cc091538c8157a`, `APPROVED`, 3 images) remains untouched with `0` listings / `0` inventory for manual seller setup via `ConfigureListingCard`.

## 4. Portal-by-Portal UX Summary

| Portal | Automated / Simplified | Preserved Controls |
| --- | --- | --- |
| **Sk infinity (Buyer)** | Auto token refresh, searchable catalogue/categories/brands, variant chips, live price/discount/stock, PIN delivery check | Full manual checkout, address, wishlist, order/return tracking |
| **Skinfinity Seller Centre** | Auto-assigned immutable SKUs, unified Add/Edit Product Workspace, inline commercial controls (price/MRP/return/activate/stock), status-based login redirect, full revision editor, sticky sidebar | Sellers control price, MRP, stock, thresholds, return window, delivery PIN rules |
| **Skinfinity Admin Portal** | Auto token refresh, structured seller/product detail review pages, revision diff table (`Current Approved` vs `Proposed Change`), explicit rejection-reason validation, authorized GridFS document review | Explicit audit-logged approve/reject/suspend decisions |

## 5. Honestly Deferred / Open Audit Items (₹0 Budget)

- **Batch 4 upgrades implemented (Phase 19.8B.5 continuation)**:
  - Dedicated **`AdminReconciliationPage`** (`/finance/reconciliation`) wired to `GET /admin/finance/reconciliation`.
  - Dedicated **Dead-Letter Jobs** mode (`/system/dead-letter`) on `AdminSystemJobsPage` with `DEAD_LETTER` filter, `Retry`, and `Cancel`.
  - Live **`AdminReportsPage`** (`/reports`) aggregating `/admin/dashboard` + `/admin/finance/summary` with in-browser **CSV snapshot export** (zero paid analytics cost).
  - Real MongoDB + GridFS **Marketing & Banners CMS** (`/marketing/banners`, `AUD-024`): `AdminMarketingBannersPage`, `GET/POST/PATCH/DELETE /admin/promotions`, GridFS banner image upload + `StorageService.isAssetReferenced` protection (`promotions.bannerImageAssetId`), category linking by name, scheduling/expiry/disable, and live responsive rendering on **Sk infinity** `HomePage`. Zero `AdminDeferredFeaturePage` routes remain.
- **Database-level protections verified (Phase 19.8B.5 continuation)**:
  - Non-destructively created & verified missing indexes across **all 15 existing collections** on `skinfinity_staging` (`0` errors, `0` dropped indexes, `0` modified records): `users (4)`, `sessions (4)`, `seller_memberships (3)`, `sellers (4)`, `seller_documents (3)`, `seller_serviceability (3)`, `categories (4)`, `products (5)`, `product_revisions (3)`, `seller_listings (6)`, `inventory (3)`, `inventory_movements (3)`, `notifications (2)`, `audit_logs (4)`, `file_assets (6)`.
  - `seller_listings` includes `uq_listing_global_sku` (`{ sellerSku: 1 }`, unique), `uq_listing_seller_sku` (`{ sellerId: 1, sellerSku: 1 }`, unique), and `uq_listing_seller_product_variant_nonarchived` (`{ sellerId: 1, productId: 1, variantId: 1 }`, unique partial on `DRAFT|ACTIVE|INACTIVE|SUSPENDED`).
  - Verified on `skinfinity_test`: 25 parallel atomic sequence increments (`1..25`, 0 collisions), cross-seller duplicate SKU `E11000`, duplicate offer `E11000`, and multi-seller distinct SKU allowed.
  - Added `withGeneratedSkuRetry` + unit tests for rare `E11000` legacy SKU collisions and SKU sequence growth beyond `99,999` (`ELE-PB-100000`).
- **Honestly remaining / deferred under ₹0 budget**:
  - **`AUD-022`**: Email/SMS delivery for self-service password reset & email verification (deferred — no paid email/SMS provider).
  - **`AUD-023`**: Application-level KYC encryption at rest + malware/antivirus scanning (real KYC remains blocked on staging).
  - Scheduled emailed reports / data warehouse exports remain deferred.
  - Live Razorpay / Route payments, refunds, and seller payouts remain disabled in staging.
  - Variant-level image revision editing inside `RevisionRequestCard`, full end-to-end Playwright suite (30 workflows), and physical phone reinstall remain follow-up work.
  - Release signing keystores and Google Play Console registration are deferred until Phase 20.


### Sub-batch D3 Closure Update (Verified via Real Browser E2E)
- Added `productReferenceCode` search & inline low-stock threshold + movement history panel in `SellerInventoryPage`, with backend deduplicated `LOW_STOCK` notifications.
- Replaced dead `/shipments` link on `SellerOrderDetailPage` with inline prefilled **Prepare Shipment** form (zero manual IDs).
- Added error banner on `SellerOrdersPage` (fixed silent error swallowing).
- Upgraded `SellerReturnsPage` (`CopyableReference`, sandbox refund labeling) and `SellerSupportPage` (category selector, related-order dropdown, conversation thread + seller message endpoints).
- Fixed WCAG AA timestamp contrast (`text-slate-400` → `text-slate-600`) in `ShipmentsPages.tsx` and `ReturnsSupportPages.tsx`.
- Executed `tests/e2e/seller-business-operations-ux.spec.ts`: **3 passed (28.7s)**, 0 failed, 0 skipped, 0 Axe violations (desktop + `390×844` mobile).


### Sub-batch D4 Closure Update (Verified via Real Browser E2E)
- Fixed 5 real bugs in `buyer.service.ts` / `buyer.controller.ts` (slug category/brand filter, brand search, real offer/price/MRP/discount/stock enrichment, `minPrice`/`maxPrice`/`inStock`/`price_asc`/`price_desc`, deactivated-variant offer filtering + `returnWindowDays` + `availableQuantity`).
- Upgraded `HomePage`, `ProductsPage`, `SearchPage`, and `ProductDetailPage` with real discount cards, URL-persisted filters, persisted delivery PIN with auto-revalidation, real `estimatedMinDays–estimatedMaxDays` delivery days, quantity selector, Buy Now, return policy, specifications, and Axe heading/contrast fixes.
- Executed `tests/e2e/buyer-discovery-product-ux.spec.ts`: **3 passed (23.3s)**, 0 failed, 0 skipped, 0 Axe violations (desktop + `390×844` mobile).


### Sub-batch D5 Closure Update (Verified via Real Browser E2E)
- Fixed critical production bug in `CheckoutPage`: `/addresses` → `/users/me/addresses` with `{ success, data }` unwrap & `_id → id` normalization + auto-selection of default/first saved address.
- Fixed defensive null-coalescing in `CommerceService.resolveSellerServiceability` (`r.pinCodes ?? []`, `r.states ?? []`).
- Switched **Buy Now** to isolated `/checkout?buyNowListingId=...&qty=...` preserving existing cart; added Cart MRP/% off badges, Order Detail **Track Shipments** & **Need Help?** links, `CopyableReference` on Order Confirmation/Tracking/Returns/Support, and Buyer Support category/order picker + conversation thread.
- Executed `tests/e2e/buyer-checkout-orders-ux.spec.ts`: **3 passed (29.0s)**, 0 failed, 0 skipped, 0 Axe violations (desktop + `390×844` mobile).


### Sub-batch D6 Closure Update (Verified via Real Browser E2E)
- Added missing Admin sidebar links for **Support** (`/support`), **Reconciliation** (`/finance/reconciliation`), and **Dead-Letter Jobs** (`/system/dead-letter`).
- Upgraded `AdminSupportPage` with full conversation thread management, `CUSTOMER VISIBLE` reply composer, `INTERNAL NOTE` composer (verified hidden from Buyer API), and ticket resolution; added `CopyableReference` for return/ticket/dispute references.
- Hardened CSV exports in `AdminReportsPage` against spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Executed `tests/e2e/admin-operations-ux.spec.ts`: **3 passed (22.9s)**, 0 failed, 0 skipped, 0 Axe violations (desktop + `390×844` mobile), using real TOTP MFA.


### Sub-batch D7 Closure Update (Verified via Real Browser E2E)
- Removed 3 duplicate `/notifications` routes from `SellerPortalController` so the canonical `NotificationsController` (`jobs.controller.ts`) serves `{ items, unreadCount }` to Buyer, Seller, and Admin.
- Upgraded `NotificationList` timestamp contrast (`text-slate-400` → `text-slate-600`) in `@marketplace/ui` across all 3 apps.
- Added `aria-label` on Buyer header search input and `aria-hidden` + contrast fix on search icon.
- Executed `tests/e2e/shared-navigation-notifications-ux.spec.ts`: **2 passed (20.1s)**, 0 failed, 0 skipped, 0 Axe violations, 0 horizontal overflow across all 6 viewports (`360×800` through `1440×900`).
- Rebuilt **both Buyer and Seller Android debug APKs** targeting `https://skinfinity-api-staging.onrender.com/api/v1`.


### Sub-batch D8 Final Closure Summary (Batch D Complete)
- **Route inventory verified from `router.tsx`**: Buyer **40**, Seller **35**, Admin **37** (**112 total**).
- **All 8 Playwright E2E suites passed**: **22/22 tests passed, 0 failed, 0 skipped, 0 Axe violations** (desktop + mobile `390×844` + 6-viewport overflow audit).
- Caught & resolved `getByLabel('Search products', { exact: true })` strict-mode collision in `buyer-discovery-product-ux.spec.ts` caused by D7's Buyer header `aria-label`.
- Remaining technical stress/fault-injection items cleanly assigned to **Batch F / Phase 19.9**; deferred ₹0-budget items (`AUD-022`, `AUD-023`, live payments/payouts, push notifications, physical Android Batch G) explicitly documented.


### Batch E Closure Update (Safe Orphan Cleanup)
- Verified **13/13** MongoDB-backed orphan cleanup & concurrency safety checks on `skinfinity_test` and completed read-only dry-run on `skinfinity_staging` (`0` deletions, automatic physical deletion remains disabled).
