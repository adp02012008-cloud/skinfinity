# Collection Catalogue (51 Collections)

| # | Domain | Collection | Purpose |
|---|---|---|---|
| 1 | Users | `users` | Accounts, roles, status, deletion requests |
| 2 | Users | `roles` | System roles (`BUYER`, `SELLER_*`, `*_ADMIN`) |
| 3 | Users | `permissions` | Fine-grained RBAC permission codes |
| 4 | Users | `sessions` | Hashed refresh tokens & TTL expiry |
| 5 | Users | `password_reset_tokens` | Single-use hashed reset tokens with TTL |
| 6 | Users | `seller_memberships` | User-to-seller role memberships |
| 7 | Users | `addresses` | Private buyer delivery addresses |
| 8 | Sellers | `sellers` | Seller store profiles & verification status |
| 9 | Sellers | `seller_documents` | KYC documents metadata (linked to GridFS) |
| 10 | Sellers | `seller_serviceability` | Seller delivery PIN codes & shipping charges |
| 11 | Catalog | `categories` | Hierarchical product categories |
| 12 | Catalog | `brands` | Product brands & verification status |
| 13 | Catalog | `products` | Master product catalogue & approval state |
| 14 | Catalog | `product_variants` | Category-specific product variants |
| 15 | Catalog | `seller_listings` | Seller-specific SKU, price (paise), MRP |
| 16 | Inventory | `inventory` | `availableQuantity` (excludes reserved) & `reservedQuantity` |
| 17 | Inventory | `inventory_reservations` | Checkout stock reservations (NO TTL index) |
| 18 | Inventory | `inventory_movements` | Immutable inventory adjustment history |
| 19 | Shopping | `carts` | One active cart per buyer |
| 20 | Shopping | `wishlists` | Saved products per buyer |
| 21 | Shopping | `checkout_sessions` | Snapshots + idempotency keys |
| 22 | Orders | `orders` | Parent customer orders & immutable snapshots |
| 23 | Orders | `seller_orders` | Independent per-seller sub-orders |
| 24 | Orders | `order_status_history` | Order state transition log |
| 25 | Payments | `payments` | Payment records & idempotency keys |
| 26 | Payments | `payment_attempts` | Individual payment attempt logs |
| 27 | Payments | `webhook_events` | Deduplicated gateway webhook records |
| 28 | Payments | `refunds` | Full & partial refund records |
| 29 | Finance | `commission_rules` | Global/category/seller commission rules (bps) |
| 30 | Finance | `financial_accounts` | Accounting ledger accounts |
| 31 | Finance | `ledger_transactions` | Balanced double-entry transaction headers |
| 32 | Finance | `ledger_entries` | Immutable debit/credit entries (paise) |
| 33 | Finance | `settlements` | Seller payout batches |
| 34 | Finance | `settlement_items` | Unique per-seller-order settlement items |
| 35 | Finance | `invoices` | Configurable order/commission invoices |
| 36 | Shipping | `shipments` | Seller-managed delivery tracking |
| 37 | Shipping | `shipment_events` | Shipment status timeline |
| 38 | Returns | `returns` | Item-level return requests |
| 39 | Returns | `disputes` | Buyer/seller admin disputes |
| 40 | Reviews | `reviews` | Ratings (1–5) & verified purchase reviews |
| 41 | Promotions | `coupons` | Coupon definitions |
| 42 | Promotions | `coupon_redemptions` | Coupon usage per order |
| 43 | Promotions | `promotions` | Promotional campaigns |
| 44 | Support | `support_tickets` | Customer & seller support tickets |
| 45 | Support | `support_messages` | Messages with `isInternalNote` separation |
| 46 | Notifications | `notifications` | MongoDB-backed in-app notifications |
| 47 | Jobs | `jobs` | MongoDB-backed background job queue |
| 48 | Jobs | `outbox_events` | Reliable domain-event outbox |
| 49 | Audit | `audit_logs` | Immutable sensitive action audit log |
| 50 | Settings | `settings` | Non-secret platform configuration |
| 51 | Storage | `file_assets` | Storage-provider-agnostic file metadata |
