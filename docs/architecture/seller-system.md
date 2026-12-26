# Seller System Architecture (Skinfinity Seller Centre)

- **Multi-vendor model:** `products` (master catalogue) → `product_variants` → `seller_listings` (seller-specific SKU, price in paise, MRP) → `inventory` (`availableQuantity` excludes `reservedQuantity`) + `inventory_movements`.
- **Ownership & Context:** `SellerContextGuard` resolves active `seller_memberships` for the authenticated user (optionally narrowed by `x-seller-id` header, verified against DB membership — never trusted blindly).
- **Approval Guards:** Sellers cannot approve themselves (`verificationStatus` starts `PENDING`/`DRAFT`) or approve their own products (`approvalStatus` starts `DRAFT` → `PENDING_APPROVAL`).
- **Inventory Safety:** Stock reductions use atomic conditional update (`availableQuantity: { $gte: absDelta }`) and never modify `reservedQuantity`.
- **Staff Safety:** Last active `SELLER_OWNER` cannot be removed or demoted.
- **Deferred Modules:** Orders/Shipments (Phase 10/12), Finance/Settlements (Phase 11), Returns/Support (Phase 13).
