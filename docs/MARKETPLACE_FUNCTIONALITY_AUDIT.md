# Skinfinity — Comprehensive Marketplace Architecture, Functionality & UX Audit (Phase 19.7A)

- **Audit Date:** 2027-01-01
- **Verified Git Commit:** `36a5ec9` (`main` branch, clean working tree)
- **Repository:** `https://github.com/adp02012008-cloud/skinfinity.git`
- **Audit Scope:** Read-only code audit across `apps/api` (11 controllers, 51 Mongoose schemas, 15 unit test suites, 9 integration/e2e specs), `apps/buyer` (40 route definitions), `apps/seller` (35 route definitions), `apps/admin` (37 route definitions), Capacitor Android native apps (`in.skinfinity.buyer`, `in.skinfinity.seller`), and shared workspace packages.
- **Budget Constraint:** ₹0 development spend (no paid services introduced or recommended).
- **Important Note:** This is an **audit-only** document. No application code or staging data was modified during Phase 19.7A.

---

## 1. Executive Summary & Actual Counts

| Metric | Actual Verified Count |
| --- | ---: |
| Backend NestJS controllers | 11 |
| Mongoose schema files | 51 |
| Buyer routes (`apps/buyer/src/routes/router.tsx`) | 40 |
| Seller routes (`apps/seller/src/routes/router.tsx`) | 35 |
| Admin routes (`apps/admin/src/routes/router.tsx`) | 37 |
| Total frontend route definitions audited | **112** |
| Schema fields referencing `FileAsset` | **14** (only 4 checked by `isAssetReferenced`) |
| API unit test suites / tests | 15 suites / 79 tests |
| API live integration / e2e spec files | 9 files |
| **Discovered Issues** | **26** (6 Critical, 10 High, 7 Medium, 3 Low) |

### Core Finding
Previous phases often reported completion based on `pnpm build`, `typecheck`, `lint`, and pure unit tests passing — **without verifying real API-to-frontend payload contracts or end-to-end user journeys**. As a result, multiple critical bugs (Buyer homepage always empty, Seller dashboard always `0`, Admin storage always `403`/`0`, Buyer category/brand/store filters ignored, raw MongoDB IDs exposed to sellers) survived into `main`.

---

## 2. Discovered Issues Register (26 Issues)

| ID | App & Route | Feature | Expected | Actual | Root Cause | Relevant Files | Backend Support | Missing | Severity | Dependencies | Recommended Fix | Acceptance Criteria | Required Tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **AUD-001** | Buyer `/` | Homepage featured products | Show approved products with images & prices | Always renders `"New products arriving soon"` | `HomePage` reads `data.featuredProducts` & `primaryImageId`, API returns `newArrivals` & `primaryImageUrl` | `apps/buyer/src/pages/Pages.tsx`, `apps/api/src/modules/buyer/buyer-rules.ts` | Exists (`GET /homepage`) | Frontend mapping fix | **Critical** | None | Map `newArrivals` & reuse `resolvePublicImageUrl` | Approved products appear on Buyer home web & Android | Playwright + unit test for homepage mapping |
| **AUD-002** | Seller `/dashboard` | Store KPI dashboard | Show real product, listing, low-stock counts | Always displays `0` on all 4 cards | `DashboardPage` reads flat `totalProducts`/`activeListings`/`lowStockCount`, API returns nested `{ products, listings, inventory }` | `apps/seller/src/pages/Pages.tsx`, `apps/api/src/modules/sellers/seller-portal.service.ts` | Exists (`GET /seller/dashboard`) | Frontend mapping + order counts on backend | **Critical** | None | Map nested fields & optionally add order counts to dashboard API | Seller sees real counts after creating products/listings | Live API contract test |
| **AUD-003** | Admin `/storage` | Storage usage & cleanup API | Admin views GridFS usage, file list, runs cleanup | Returns `403 Forbidden` even for `SUPER_ADMIN`, and UI reads `totalFiles` instead of `fileCount` | `StorageController` uses `@UseGuards(JwtAuthGuard, PermissionsGuard)` without `AdminAccessGuard` (`JwtAuthGuard` intentionally sets `permissions: []`) | `apps/api/src/modules/storage/storage.controller.ts:143,153,163`, `apps/admin/src/pages/SystemAdminPages.tsx:10` | Exists (`GET /admin/storage/*`, `POST /admin/storage/cleanup`) | Add `AdminAccessGuard` + fix `fileCount` field | **Critical** | None | Add `AdminAccessGuard` to all 3 admin storage endpoints; map `fileCount` | `SUPER_ADMIN` sees real GridFS count/bytes/status | E2E guard test verifying 200 for Admin & 403 for Seller/Buyer |
| **AUD-004** | Seller `/products/new`, `/listings` | Unified product + variant + offer workflow | Seller creates product, variants (colour/size), SKU, price, stock in one flow; pending listing auto-activates/unlocks on approval | Seller must create product → wait for approval → copy MongoDB ObjectId → paste into `/listings` form separately | Disconnected pages & missing UI for `ProductVariant` + initial offer staging | `apps/seller/src/pages/ProductsPages.tsx`, `apps/api/src/modules/sellers/seller-portal.controller.ts` | Variants (`GET/POST /products/:id/variants`) & listings exist separately | Unified wizard + searchable product picker + draft offer intent | **Critical** | AUD-005 | Build unified Create Product flow + Seller offer/variant drawer; add searchable master catalogue picker | Zero raw MongoDB IDs required for sellers | E2E seller→admin→buyer workflow test |
| **AUD-005** | Seller `/products/new`, `/products/:id/edit` | Product variants (colour/size/weight) | Create/edit colour, size, attributes, variant images, per-variant SKU/price/stock | No variant UI anywhere in Seller app | `ProductVariant` schema & endpoints exist on backend only | `apps/api/src/modules/catalog/schemas/product-variant.schema.ts`, `apps/seller/src/pages/ProductsPages.tsx` | Partial (`GET/POST /variants`; missing `PATCH/DELETE /variants`) | Frontend variant builder + backend update/delete/image binding | **Critical** | None | Add variant CRUD on backend + variant matrix UI in Seller form | Seller can add Size/Colour combinations with unique SKU, price, stock | Unit + live integration tests for variant lifecycle |
| **AUD-006** | Buyer `/product/:slug` | Variant selection | Buyer picks colour/size/volume and sees matching price/stock/images | `ProductDetailPage` ignores `variants` array completely | UI only renders `offers` list without grouping/filtering by `variantId` | `apps/buyer/src/pages/CataloguePages.tsx`, `apps/api/src/modules/buyer/buyer.service.ts` | Exists (`variants` returned by `GET /products/slug/:slug`) | Variant selector chips + offer/image switching | **Critical** | AUD-005 | Add attribute chip selectors filtering `offers` & switching gallery images | Selecting a variant updates price, stock, and seller offer | Playwright test on multi-variant product |
| **AUD-007** | Buyer `/category/:slug`, `/brand/:slug`, `/store/:sellerSlug` | Filtered catalogue browsing | Show only products matching category, brand, or seller storefront | Shows exact same unfiltered `/products?sort=...&limit=24` list for every slug | `ProductsPage` reads `useParams().slug` for title only and never passes filter query or calls storefront API | `apps/buyer/src/routes/router.tsx:44-47`, `apps/buyer/src/pages/CataloguePages.tsx:76-85` | Exists (`buyer.controller.ts` category/brand/storefront endpoints) | Wire slug filters & seller storefront endpoint | **High** | None | Pass `category`, `brand`, or call `/sellers/:slug` in `ProductsPage` | Each category/brand/store shows only matching items | Integration + browser filter test |
| **AUD-008** | Buyer `/offers` | Promotions & offers page | Show active promotions from MongoDB | Hardcoded empty state (`"No active promotions right now"`) | Route mounts `CatalogueSectionPage` with static copy | `apps/buyer/src/routes/router.tsx:48` | Partial (`homepage.promotions` exists) | Dedicated `OffersPage` calling live promotions API | **High** | None | Build `OffersPage` querying promotions/discounted listings | Active promotions render live; empty state only when DB is empty | Browser test |
| **AUD-009** | Seller `/listings` | Master catalogue discovery | Search approved master products by name/category & click "Sell This Product" | Raw text input asking for `Approved Product ID` | `GET /seller/catalogue/search` exists on backend but is never called by Seller UI | `apps/seller/src/pages/ProductsPages.tsx:520` | Exists (`GET /seller/catalogue/search`) | Searchable picker modal/drawer + variant dropdown | **High** | None | Add master catalogue search UI calling `/seller/catalogue/search` | Seller selects product by name/thumbnail, never pastes ObjectId | Browser test |
| **AUD-010** | Seller `/inventory` | Inventory display & adjustments | Show product name, variant label, SKU, available, reserved, safety stock, reason input | Displays raw MongoDB `i.id` (`font-mono text-xs`); hardcoded reason `'Manual stock adjustment'`; no safety stock edit or movement history UI | `SellerPortalService.listInventory` returns bare inventory docs without product/listing join | `apps/seller/src/pages/ProductsPages.tsx:595`, `apps/api/src/modules/sellers/seller-portal.service.ts` | History & settings endpoints exist | Backend populate/lookup + UI for reason, safety stock, history | **High** | None | Return `productName`, `sellerSku`, `variantLabel` from `listInventory`; wire history & settings UI | Seller identifies stock rows by SKU/product name | Live integration test |
| **AUD-011** | Backend `StorageService` | File reference integrity & cleanup | Protect ALL 14 `FileAsset`-referencing schema fields from deletion/cleanup; prevent attach-vs-delete race | `isAssetReferenced` only checks 4 fields (`products.imageAssetIds`, `sellers.logoAssetId/bannerAssetId`, `seller_documents.fileAssetId`); misses 10 fields including `product_variants.imageAssetIds`, `returns.evidenceAssetIds`, `disputes.evidenceAssetIds`, `shipments.deliveryProofAssetId`, `support_messages.attachmentAssetIds`, `reviews.imageAssetIds`, `invoices.documentAssetId`, `users.profileImageAssetId`, `brands.logoAssetId`, `categories.imageAssetId`; check is non-atomic | Incomplete model list in `StorageService.isAssetReferenced` | `apps/api/src/modules/storage/services/storage.service.ts` | Partial | Add all 14 reference checks + atomic conditional delete/reference lock | **High** | None | Inspect all 14 collections via Mongoose `db.collection(...)` & re-check reference inside transaction/lease | Referenced variant/return/dispute/delivery files cannot be deleted | Unit + live race condition test |
| **AUD-012** | Admin `/marketing/banners`, `/reports` | Marketing & Analytics pages | Dedicated banner management and analytics reports | Both routes silently render `<AdminDashboardPage />` | Placeholder route aliases left in router | `apps/admin/src/routes/router.tsx:66-67` | Missing full banners/reports APIs | Dedicated pages or honest "Planned" banner until implemented | **High** | None | Remove misleading dashboard aliases; build real reports/banners or mark deferred honestly | Clicking route shows accurate content, never unrelated dashboard | Manual + Playwright nav check |
| **AUD-013** | Admin `/finance/reconciliation`, `/system/dead-letter` | Reconciliation & Dead-letter views | Dedicated views filtered to reconciliation mismatches / dead-letter jobs | Alias to generic `<AdminSettlementsPage />` / `<AdminSystemJobsPage />` | Route aliasing | `apps/admin/src/routes/router.tsx:65,72` | Partial | Filter props (`statusFilter="DEAD_LETTER"`) & reconciliation panel | **Medium** | None | Pass filter props and dedicated heading | Dead-letter route shows only failed/dead-letter jobs | Browser test |
| **AUD-014** | Seller `/business/documents` | Document verification status | Show real status (`PENDING`, `APPROVED`, `REJECTED`) + rejection reason | Reads `d.status` instead of `d.verificationStatus`; every doc displays `'SUBMITTED'` | Field name mismatch | `apps/seller/src/pages/BusinessPages.tsx:64-85` | Exists (`GET /seller/documents`) | Read `verificationStatus` & `rejectionReason` | **High** | None | Fix field mapping & show rejection reason badge | Rejected/approved docs display accurate state to seller | Browser test |
| **AUD-015** | Seller `/business/staff` | Staff management | Display staff name/email, allow role change & revoke | Displays raw `m.id` when `fullName`/`email` absent; no role edit/remove buttons | Missing populate on `listStaff` + missing UI actions | `apps/seller/src/pages/BusinessPages.tsx:154`, `apps/api/src/modules/sellers/seller-portal.service.ts` | Role update & revoke endpoints exist | Populate user summary + wire role/revoke buttons | **Medium** | None | Populate `userId` (`fullName`, `email`) and add owner-only actions | Owner sees human names and can demote/remove staff | Unit + browser test |
| **AUD-016** | Seller `/settings/delivery` | Delivery rule management | Add, edit, and delete serviceable PIN rules | Add works; **no delete button** and no free-shipping threshold input | UI omits existing `DELETE /seller/serviceability/:id` | `apps/seller/src/pages/BusinessPages.tsx:92-151` | Exists (`DELETE /seller/serviceability/:id`) | Delete button + confirmation + threshold field | **Medium** | None | Add delete action and optional `freeShippingThresholdPaise` | Seller can remove obsolete PIN rules safely | Browser test |
| **AUD-017** | Seller `/business/profile` | Store profile editing | Controlled form pre-populated with live values + logo/banner upload | Uses `defaultValue` with empty `useState('')`; editing one field can miss latest fetched value | Uncontrolled inputs | `apps/seller/src/pages/BusinessPages.tsx:8-54` | Exists (`PATCH /seller/profile`) | Controlled state sync + `ProductImageManager`-style logo/banner picker | **Medium** | None | Sync form state via `useEffect` on profile load | Saving updates store name/description reliably | Browser test |
| **AUD-018** | Seller `/products/:id/edit` | Approved product revisions | Seller can submit a moderated revision for an approved product without modifying live product | Approved products are strictly read-only with no revision request workflow | No `ProductRevision` schema/workflow yet | `apps/api/src/modules/sellers/seller-portal.service.ts`, `apps/seller/src/pages/ProductsPages.tsx` | Missing | `ProductRevision` draft/pending/approved/rejected workflow | **High** | AUD-005 | Add revision entity; keep live approved doc untouched until admin approves | Edits to approved products never bypass moderation | Integration test |
| **AUD-019** | Seller `/products` | Product pagination, search & status filter | Search by name, filter by status (`DRAFT`/`PENDING`/`APPROVED`/`REJECTED`), paginate | Loads first 20 products only, no search/filter/pagination UI | Missing query controls in `SellerProductsPage` | `apps/seller/src/pages/ProductsPages.tsx:45-185` | Exists (`status`, `search`, `page`, `limit`) | Add search, status tabs, pagination | **Medium** | None | Wire existing query params | Seller with >20 products can find any item | Browser test |
| **AUD-020** | Buyer `/account/profile` | Profile phone persistence | Shows saved phone number in Profile form | `phone` initializes to `''` and is never loaded from API | Missing `/users/me` fetch | `apps/buyer/src/pages/AccountPages.tsx:96-119` | Exists (`GET /users/me`) | Fetch current user profile on mount | **Medium** | None | Load `GET /users/me` and populate `fullName`/`phone` | Saved phone appears after reload | Browser test |
| **AUD-021** | Buyer `/account/security` | Account deletion confirmation | Require confirmation modal & password before requesting deletion | Single click on `Request account deletion` fires API immediately | Missing confirmation dialog | `apps/buyer/src/pages/AccountPages.tsx:257` | Exists | Confirmation step + warning text | **Medium** | None | Add inline/modal confirmation | Accidental tap cannot request deletion | Browser test |
| **AUD-022** | Buyer & Seller Auth | Forgot / reset password & email verification | Self-service password reset & email verification | No working email delivery (free-tier ₹0 constraint) | `password_reset_tokens` schema exists, no SMTP provider | `apps/api/src/modules/users/schemas/password-reset-token.schema.ts` | Schema only | Intentionally deferred pending ₹0/paid email decision | **High (Launch)** | Email provider | Keep flagged as commercial-launch blocker | Real password reset emails delivered before launch | E2E token flow |
| **AUD-023** | Seller & Admin | Real KYC encryption & antivirus scanning | Encrypt sensitive KYC files at rest & scan uploads before Admin opens | Plain GridFS storage; no ClamAV/malware scanning | ₹0 M0 hosting constraint | `apps/api/src/modules/storage/services/storage.service.ts` | Staging fictional docs only | Envelope encryption + malware scanner | **High (Launch)** | Hosting/infra | Keep real KYC collection blocked until implemented | Real PAN/GST never stored unencrypted | Security audit |
| **AUD-024** | Backend `StorageService` | Automatic orphan cleanup scheduling | Scheduled background cleanup of abandoned uploads | Manual admin endpoint `POST /admin/storage/cleanup` only | Not yet registered as a `jobs` handler | `apps/api/src/modules/storage/storage.controller.ts:164` | Endpoint exists | Register as periodic MongoDB job (Phase 14 worker) | **Low** | AUD-003, AUD-011 | Add daily dry-run/cleanup job handler | Orphans >24h purged automatically after ref check | Jobs live test |
| **AUD-025** | Backend `seller-portal` | Seller order count & earnings on dashboard | Dashboard reflects real pending/active orders | `getDashboard` omits order counts | Never joined `seller_orders` | `apps/api/src/modules/sellers/seller-portal.service.ts:207` | Exists in `seller_orders` | Add `orders` summary counts | **Low** | AUD-002 | Count `CONFIRMED`/`ACCEPTED`/`PACKING` orders | Seller sees incoming orders on home screen | Unit test |
| **AUD-026** | Buyer & Seller Android | Hardware-backed APK rebuild & live UI testing | Test every updated screen on physical phone `RZCY603ZCGN` | APKs rebuilt cleanly at `6a87e39`/`36a5ec9` but not reinstalled/tested live while phone was disconnected | Physical device disconnected during Phases 19.6 | `apps/buyer/android`, `apps/seller/android` | Keystore auth verified earlier | Reinstall + physical smoke test after Render deploy | **Medium** | Render deploy | Install both APKs & run end-to-end phone test | Both apps pass login → create product → approve → buy | Manual + Logcat |

---

## 3. Feature Matrices

**Status Legend:** `VERIFIED` (code + live test) · `IMPL-UNVERIFIED` (implemented, not yet live-tested) · `PARTIAL` · `BACKEND-ONLY` · `PLACEHOLDER` · `BROKEN` · `DEFERRED`

### 3.1 Seller Feature Matrix (`apps/seller`, 35 routes)
| Area | Feature | Status | Notes |
| --- | --- | --- | --- |
| Auth & Business | Registration & 7-step onboarding | `VERIFIED` | Tested with `Demo Essentials / Demo Traders` |
| Auth & Business | Login persistence & logout (Android Keystore) | `VERIFIED` | Verified in Phase 19.3–19.4 |
| Auth & Business | Document submission & status | `PARTIAL` | Upload works; `/business/documents` reads wrong field (`d.status` vs `verificationStatus`, AUD-014) |
| Auth & Business | Business profile editing | `PARTIAL` | Uncontrolled inputs; no logo/banner UI (AUD-017) |
| Auth & Business | Delivery PIN settings | `PARTIAL` | Create works; no delete button (AUD-016) |
| Auth & Business | Staff management | `PARTIAL` | Raw IDs shown; no role/revoke buttons (AUD-015) |
| Auth & Business | Password reset / email verify / account closure | `DEFERRED` | Needs email provider / closure flow (AUD-022) |
| Dashboard | Store KPI overview | `BROKEN` | Reads flat fields instead of nested response (AUD-002) |
| Catalogue | Add Product + `ProductImageManager` | `IMPL-UNVERIFIED` | Built in Phase 19.6 (`36a5ec9`); needs Render deploy + live UI test |
| Catalogue | Edit Draft / Rejected Product | `IMPL-UNVERIFIED` | Built in Phase 19.6 (`36a5ec9`) |
| Catalogue | Product variants (colour/size/weight) | `BACKEND-ONLY` | Schema + `GET/POST /variants` exist; zero UI (AUD-005) |
| Catalogue | Approved product revision requests | `DEFERRED` | Currently read-only; no revision workflow (AUD-018) |
| Catalogue | Master catalogue search ("Sell existing") | `BACKEND-ONLY` | `GET /seller/catalogue/search` exists; no UI (AUD-009) |
| Pricing & Stock | Create listing (price/MRP/SKU/stock) | `PARTIAL` | Works only if user manually pastes raw MongoDB Product ID (AUD-004, AUD-009) |
| Pricing & Stock | Inventory adjustments | `PARTIAL` | Displays raw IDs; no reason input, safety stock edit, or history UI (AUD-010) |
| Operations | Orders / Shipments / Returns / Finance / Notifications / Support | `IMPL-UNVERIFIED` | Routes & APIs exist; not yet live-tested with real orders on staging |

### 3.2 Buyer Feature Matrix (`apps/buyer`, 40 routes)
| Area | Feature | Status | Notes |
| --- | --- | --- | --- |
| Discovery | Homepage featured products | `BROKEN` | Reads `featuredProducts` / `primaryImageId` instead of `newArrivals` / `primaryImageUrl` (AUD-001) |
| Discovery | Category / Brand / Storefront filtering | `BROKEN` | Ignores `:slug` / `:sellerSlug` (AUD-007) |
| Discovery | Offers / Promotions page | `PLACEHOLDER` | Hardcoded empty state (AUD-008) |
| Discovery | Product listing & Product detail gallery | `IMPL-UNVERIFIED` | Fixed in `36a5ec9` to use `primaryImageUrl` & `imageUrls` + API origin |
| Discovery | Variant selection (colour/size) | `PARTIAL` | Backend returns `variants`; Buyer UI ignores them (AUD-006) |
| Discovery | Search suggestions / filters / reviews UI | `PARTIAL` | Search works; no autocomplete/price filters/review submission UI |
| Account | Register, Login, Keystore persistence, Logout | `VERIFIED` | Passed physical phone test |
| Account | Profile, Addresses, Security, Sessions | `PARTIAL` | Built; profile phone not fetched (AUD-020), deletion lacks confirm (AUD-021) |
| Commerce | Cart, Checkout, Orders, Tracking, Returns, Support, Notifications | `IMPL-UNVERIFIED` | Routes & APIs exist; blocked pending first approved product + active listing on staging |

### 3.3 Admin Feature Matrix (`apps/admin`, 37 routes)
| Area | Feature | Status | Notes |
| --- | --- | --- | --- |
| Auth | Login + TOTP MFA + Portal isolation | `VERIFIED` | Live on `skinfinity-admin.vercel.app` |
| Dashboard | Live nested metrics | `VERIFIED` | Fixed in Phase 19.5 |
| Sellers | Queue, Seller Details, Private Doc Download, Approve/Reject | `VERIFIED` | Tested with `Demo Essentials / Demo Traders` |
| Catalogue | Product list + `AdminProductDetailPage` + Image preview | `IMPL-UNVERIFIED` | Built in `6a87e39`; needs Render deploy + live review test |
| Catalogue | Categories & Brands CRUD | `VERIFIED` | 6 categories seeded in `skinfinity_staging` |
| Storage | Usage report, file list, orphan cleanup | `BROKEN` | Missing `AdminAccessGuard` (`403`) + `totalFiles` mismatch (AUD-003) |
| Marketing & Reports | `/marketing/banners`, `/reports` | `PLACEHOLDER` | Render `<AdminDashboardPage />` (AUD-012) |
| Finance & System | `/finance/reconciliation`, `/system/dead-letter` | `PARTIAL` | Alias to unfiltered parent pages (AUD-013) |

### 3.4 Android Functionality Matrix
| Capability | Buyer (`in.skinfinity.buyer`) | Seller (`in.skinfinity.seller`) | Status |
| --- | --- | --- | --- |
| HTTPS Render API connectivity | Yes | Yes | `VERIFIED` |
| Hardware-backed Keystore AES-256-GCM auth | `SecureStoragePlugin.java` | `SecureStoragePlugin.java` | `VERIFIED` |
| Separate key aliases & `MODE_PRIVATE` prefs | Yes | Yes | `VERIFIED` |
| Session persistence across app restarts | Yes | Yes | `VERIFIED` |
| Public product image origin resolution | Fixed in `36a5ec9` | N/A (uses Bearer blob) | `IMPL-UNVERIFIED` |
| Native camera/photo picker polish | N/A | Uses HTML `<input type="file">` | `PARTIAL` |
| Push notifications (FCM) | Not configured (₹0) | Not configured (₹0) | `DEFERRED` |
| Play Store signing / release bundle | Debug APK only | Debug APK only | `DEFERRED` |

---

## 4. Product, Variant & Database Relationship Audit

1. **Current model chain:**
   - `Product` (`products`) — master catalogue item (`createdBySellerId`, `categoryId`, `brandId`, `imageAssetIds[]`, `approvalStatus`).
   - `ProductVariant` (`product_variants`) — linked via `productId`, unique `(productId, variantCode)`, has `size`, `colour`, `weightOrVolume`, `attributes`, `imageAssetIds[]`, `isActive`.
   - `SellerListing` (`seller_listings`) — linked via `sellerId`, `productId`, `variantId` (nullable), unique `(sellerId, sellerSku)`, holds `sellingPricePaise`, `mrpPaise`, `listingStatus`, `returnWindowDays`.
   - `Inventory` (`inventory`) — 1:1 with `SellerListing` via unique `listingId`, holds `availableQuantity` (excludes reserved), `reservedQuantity`, `safetyStock`, `version`.
2. **Order history protection:** `SellerOrder.itemSnapshots` stores immutable snapshot records at checkout time, so later edits to product name, images, or listing prices cannot corrupt historical orders.
3. **Price/stock independence:** Confirmed — `SellerListing` and `Inventory` are separate from `Product`/`ProductVariant`, so sellers can update prices and stock without altering shared master catalogue fields.
4. **Key structural gaps:**
   - No UI for `ProductVariant` creation/editing/image association.
   - No unified creation flow combining `Product` + optional `ProductVariant`(s) + seller's own draft `SellerListing` + initial `Inventory` (leaving listing `DRAFT` until admin approves the product).
   - No `ProductRevision` workflow for safe moderated edits to `APPROVED` products.
   - `StorageService.isAssetReferenced` misses 10 of 14 `FileAsset` schema references (AUD-011).

### Proposed Unified Product Creation Workflow (Zero Breaking Changes)
Keep the existing 4-collection architecture (`Product` → `ProductVariant` → `SellerListing` → `Inventory`) and add:
1. **Path A — "Sell an Existing Product":** Search master catalogue (`GET /seller/catalogue/search`) → pick product & variant visually → enter SKU, selling price, MRP, initial stock → create listing directly (zero raw IDs).
2. **Path B — "Add a New Product" (single wizard):**
   - Step 1: Basics (Name, Category, Brand, Description, Short Description).
   - Step 2: Images (`ProductImageManager`, max 5, primary + order).
   - Step 3: Variants (toggle "This product has variants" → add Colour/Size/Weight combinations with optional variant images).
   - Step 4: Pricing & Stock (for single product OR each variant: auto-suggested SKU, Selling Price ₹, MRP ₹, auto-computed Discount %, Initial Stock, Return Window).
   - Step 5: Review & Save Draft / Submit for Approval.
   - **Backend orchestration:** Single transactional endpoint creates `Product` (`DRAFT`/`PENDING_APPROVAL`), `ProductVariant`(s), seller's `SellerListing`(s) (`DRAFT` — cannot activate until product is `APPROVED`), and `Inventory` rows. On admin approval, seller's prepared listings become eligible for 1-click activation (no manual ID copy-paste!).

---

## 5. Direct Answers to Final Audit Questions

1. **What essential marketplace features are still missing?**
   - Unified Seller product + variant + offer creation, Seller master catalogue search UI, Buyer variant selection, Buyer category/brand/storefront filtering, real `OffersPage`, approved product revision workflow, full 14-model GridFS reference protection, and Admin `AdminAccessGuard` on storage endpoints.
2. **Which previous phases were marked complete prematurely?**
   - **Phase 9 (Buyer storefront):** Homepage (`featuredProducts` vs `newArrivals`), category/brand/storefront filtering, and product image field names were never verified live end-to-end.
   - **Phase 7 (Seller portal):** Dashboard KPI mapping, raw ObjectId listing creation, raw ID inventory display, document `status` field mismatch, and missing variant UI survived.
   - **Phase 8 / 19.6 (Admin storage):** Storage endpoints lacked `AdminAccessGuard` (`403` for everyone) and `fileCount` mismatch.
3. **Which workflows would confuse an ordinary seller?**
   - Copying/pasting raw MongoDB `productId` strings, seeing raw inventory IDs, seeing `0` on the dashboard after adding data, and having no Colour/Size options when adding products.
4. **Which workflows could cause incorrect prices, orders, or stock?**
   - Missing variant selector on Buyer PDP when multiple variant listings exist under one product; non-atomic `isAssetReferenced` deletion race condition; and lack of SKU/product name on Seller inventory adjustment rows.
5. **Which features are implemented in the backend but not exposed properly?**
   - `GET /seller/catalogue/search`, `GET/POST /seller/products/:id/variants`, `PATCH/DELETE /seller/staff/:id`, `DELETE /seller/serviceability/:id`, `GET /seller/inventory/:id/history`, `PATCH /seller/inventory/:id/settings`, Buyer category/brand/storefront endpoints, and Admin storage cleanup (`POST /admin/storage/cleanup`).
6. **Which parts require structural corrections?**
   - Unified transactional product+variant+listing creation endpoint, `ProductRevision` schema for moderated edits to approved products, and complete 14-model atomic `FileAsset` reference checking.
7. **Which parts require only frontend improvements?**
   - AUD-001 (Homepage), AUD-002 (Seller Dashboard), AUD-006 (Buyer variant picker), AUD-007 (Buyer slug filters), AUD-008 (Offers), AUD-009 (Catalogue picker), AUD-010 (Inventory labels), AUD-012/013 (Admin routes), AUD-014/015/016/017/019 (Seller business/product tables), AUD-020/021 (Buyer account).
8. **What should be fixed before Google Play publication?**
   - Fix all **Critical** and **High** issues (`AUD-001` through `AUD-012`, `AUD-014`), run real end-to-end physical phone testing of Seller→Admin→Buyer flows, configure release signing keystores, privacy policy/account deletion finalization, and Play Store metadata.
9. **What can safely be deferred until commercial launch?**
   - Real KYC encryption & malware scanning (while staging uses fictional docs only), paid email/SMS providers for password reset, live Razorpay/Route payments & payouts, push notifications (FCM), and Redis/search scaling.
10. **Can all required staging improvements be implemented under the existing ₹0 budget?**
    - **Yes.** Every single fix in Sections 2–4 uses only existing NestJS, React, MongoDB Atlas M0, GridFS, Capacitor, Render Free, and Vercel Hobby infrastructure.

---

## 6. Prioritized Implementation Roadmap

1. **Batch 1 — Immediate Critical Contract & Security Fixes (Fastest Wins):**
   - `AUD-003`: Add `AdminAccessGuard` to `StorageController` admin routes + fix `fileCount`.
   - `AUD-001`: Fix Buyer `HomePage` (`newArrivals` + `resolvePublicImageUrl`).
   - `AUD-002` + `AUD-025`: Fix Seller `DashboardPage` nested response mapping.
   - `AUD-007` + `AUD-008`: Fix Buyer `/category/:slug`, `/brand/:slug`, `/store/:sellerSlug`, and `/offers`.
   - `AUD-014`: Fix Seller documents `verificationStatus` display.
   - `AUD-011`: Expand `StorageService.isAssetReferenced` to all 14 `FileAsset` schema fields.
2. **Batch 2 — Unified Seller Product, Variant & Listing Workflow:**
   - `AUD-004` + `AUD-005` + `AUD-009`: Unified "Add New Product" wizard (with Colour/Size variants + draft price/SKU/stock) & "Sell Existing Product" searchable catalogue picker (zero raw MongoDB IDs!).
   - `AUD-010` + `AUD-015` + `AUD-016` + `AUD-017` + `AUD-019`: Human-readable Inventory, Staff, Delivery delete, controlled Profile, Product search/filter/pagination.
3. **Batch 3 — Buyer Variant Selection & Admin Cleanup:**
   - `AUD-006`: Buyer PDP variant selector chips & dynamic offer/image switching.
   - `AUD-012` + `AUD-013` + `AUD-020` + `AUD-021`: Clean Admin placeholder aliases, Buyer profile fetch & delete confirmation.
4. **Batch 4 — Revision Workflow & Live End-to-End Verification:**
   - `AUD-018` + `AUD-024`: `ProductRevision` schema/workflow + scheduled orphan cleanup job.
   - `AUD-026`: Reinstall both APKs on `RZCY603ZCGN` and execute full live Seller → Admin → Buyer test pass.


### Phase 19.8B.5 — Sub-batch D3 Verification Status
- Verified Seller Inventory, Orders, Prepare Shipment, Shipment Detail, Returns, Finance/Earnings, and Support end-to-end in Chromium against `skinfinity_test` (`tests/e2e/seller-business-operations-ux.spec.ts`: **3 passed, 0 failed, 0 skipped, 0 Axe violations**).
- Confirmed `Demo Wireless Headphones` remains untouched in `skinfinity_staging`.
- Deferred/pending items remain unchanged: physical Android device testing (Batch G), Render manual deploy (`autoDeploy: false`), `AUD-022`/`AUD-023`, and live payments/refunds/payouts under ₹0 budget.


### Phase 19.8B.5 — Sub-batch D4 Verification Status
- Verified Buyer Homepage, Marketing Banner windows, Search, Filters/Sorting, Product Cards, Product Details, Variant Selection, Multi-Seller Offers, PIN Serviceability, Add to Cart, and Deactivated-Variant Backend Guard end-to-end in Chromium against `skinfinity_test` (`tests/e2e/buyer-discovery-product-ux.spec.ts`: **3 passed, 0 failed, 0 skipped, 0 Axe violations**).
- Confirmed `Demo Wireless Headphones` remains untouched in `skinfinity_staging`.
- Remaining items: physical Android device testing (Batch G), Render manual deploy (`autoDeploy: false`), `AUD-022`/`AUD-023`, live payments/refunds/payouts under ₹0 budget, and Sub-batch D5 (Buyer cart, checkout, orders, returns, support).


### Phase 19.8B.5 — Sub-batch D5 Verification Status
- Verified Buyer Cart, Checkout, Address Selection, Unserviceable PIN Blocking, Multi-Seller Split Orders, Sandbox Payment Failure/Retry, Order Confirmation, Buy Now Cart Isolation, Order History/Detail, Tracking, Auto-Associated Support Ticket + Conversation Thread, and Cross-Buyer Isolation end-to-end in Chromium against `skinfinity_test` (`tests/e2e/buyer-checkout-orders-ux.spec.ts`: **3 passed, 0 failed, 0 skipped, 0 Axe violations**).
- Confirmed `Demo Wireless Headphones` remains untouched in `skinfinity_staging`.
- Remaining items: physical Android device testing (Batch G), Render manual deploy (`autoDeploy: false`), `AUD-022`/`AUD-023`, live payments/refunds/payouts under ₹0 budget, and Sub-batch D6 (Admin review, catalogue, marketing, finance & ops).


### Phase 19.8B.5 — Sub-batch D6 Verification Status
- Verified Admin Portal MFA Login, Dashboard, Sellers, Marketing & Banners CMS, Support Thread (including strict internal-note isolation), Reports CSV, Financial Reconciliation, and Dead-Letter Jobs end-to-end in Chromium against `skinfinity_test` (`tests/e2e/admin-operations-ux.spec.ts`: **3 passed, 0 failed, 0 skipped, 0 Axe violations**).
- Confirmed `Demo Wireless Headphones` remains untouched in `skinfinity_staging`.
- Remaining items: physical Android device testing (Batch G), Render manual deploy (`autoDeploy: false`), `AUD-022`/`AUD-023`, live payments/refunds/payouts under ₹0 budget, and Sub-batch D7 (shared navigation, notifications, accessibility & mobile).


### Phase 19.8B.5 — Sub-batch D7 Verification Status
- Verified canonical `/notifications` API, read/unread persistence, cross-seller/cross-buyer isolation, mobile drawer navigation, Axe accessibility, and 6-viewport responsive overflow (`tests/e2e/shared-navigation-notifications-ux.spec.ts`: **2 passed, 0 failed, 0 skipped, 0 Axe violations**).
- Both Buyer & Seller Android debug APKs rebuilt against staging API URL.
- Remaining items: physical Android device testing (Batch G), Render manual deploy (`autoDeploy: false`), `AUD-022`/`AUD-023`, live payments/refunds/payouts under ₹0 budget, and **Sub-batch D8** (final route-by-route verification & audit closure).


### Phase 19.8B.5 — Sub-batch D8 Final Batch D Closure
- **Actual route counts**: Buyer `40`, Seller `35`, Admin `37` (`112` total).
- **E2E regression status**: **8/8 suites passed (22/22 tests, 0 failed, 0 skipped, 0 Axe violations)** against live NestJS API & `skinfinity_test`.
- **Classification honesty**: Core discovery, onboarding, product/variant/revision lifecycle, inventory, orders, shipments, returns, sandbox payment, support threads, canonical notifications, and Admin TOTP MFA flows are **FUNCTIONALLY VERIFIED** via real browser E2E. Stress/fault-injection concurrency items remain **IMPLEMENTED — VERIFICATION PENDING** (Batch F / Phase 19.9). `AUD-022`, `AUD-023`, live payments/refunds/payouts, background push, and physical Android testing (Batch G) remain **INTENTIONALLY DEFERRED**.
- Confirmed `Demo Wireless Headphones` remains untouched in `skinfinity_staging`.


### Phase 19.8B.5 — Batch E Storage Cleanup Status
- `StorageService.isAssetReferenced` hardened with nested `product_revisions` variant image arrays and `credit_notes.documentAssetId`.
- `cleanupUnreferencedUploads` enforces 7-day retention, 50-item batch cap, `dryRun: true` default, fail-closed reference checks, and exclusive atomic `DELETION_PENDING` claim with rollback.
- Read-only `skinfinity_staging` assessment: `11` active assets (`724,372` bytes), `3` protected seller documents, `8` within 7-day retention, `0` eligible orphan candidates, `0` deletions.
