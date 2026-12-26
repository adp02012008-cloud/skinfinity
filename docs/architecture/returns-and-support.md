# Skinfinity — Returns, Refunds, Support & Disputes Architecture (Phase 13)

## Overview

All returns, reverse logistics, support tickets, messages, and disputes are MongoDB-backed inside Skinfinity (**₹0 budget**; no Zendesk, Freshdesk, paid live chat, courier APIs, Redis, BullMQ, or S3).

## Key Invariants

1. **No concurrent over-returning (write-skew prevention):** `createReturnRequest` acquires a write lock on the shared `SellerOrder` document via `findOneAndUpdate` inside the MongoDB transaction before summing active returns (`REQUESTED`..`COMPLETED`).
2. **Sellable-only, single-shot restocking:** `inspectReturn` enforces `sellable + unsellable === received <= approved` and restores **only** `sellableQuantity` guarded by `restocked: false` → `true`. Damaged/unsellable units never return to available stock.
3. **Purchase-time refund math:** Partial refunds are computed strictly from immutable purchase-time net paid snapshots (`floor(lineTotalPaidPaise * returnedQty / purchasedQty)`).
4. **Support internal-note isolation:** `support_messages` are stored separately from `support_tickets`. Messages with `isInternalNote: true` are strictly excluded from buyer and seller queries.
5. **Ownership isolation:** Buyers, sellers, and admins only access resources within their verified identity, seller context, and RBAC permissions.
