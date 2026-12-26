# Skinfinity — Seller-Managed Delivery Architecture (Phase 12)

## Overview

Sellers independently manage physical delivery via `SELF_DELIVERY`, `LOCAL_DELIVERY`, or `COURIER`. No paid courier APIs, tracking APIs, SMS OTP services, Redis, BullMQ, or S3 are used.

## Key Invariants

1. **Unpaid orders cannot be shipped**: Shipment creation requires `paymentStatus === 'CAPTURED'` and excludes `PENDING_PAYMENT`/`CANCELLED` orders.
2. **Overshipment impossible**: `createShipment` validates `sum(activeAllocatedQty) + requestedQty <= purchasedQty` inside a MongoDB transaction.
3. **Explicit state machine**: `PENDING -> PACKING -> READY_TO_SHIP -> SHIPPED -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED`, plus `FAILED` reattempt and `RETURNED` (RTO) flows.
4. **Safe tracking URLs**: Only `https://` URLs are allowed; `javascript:`, `data:`, `file:`, and `http:` are rejected.
5. **Independent delivery confirmation**: Seller-reported delivery sets `deliveryConfirmationStatus: 'SELLER_MARKED'` only. `SellerOrder.orderStatus` advances to `DELIVERED` only when all purchased items are `BUYER_CONFIRMED` or `ADMIN_VERIFIED`.
6. **Private delivery proof**: Linked strictly to seller-owned `file_assets` in MongoDB GridFS.
7. **Ownership isolation**: Seller A cannot access Seller B's shipments; Buyer A cannot view/confirm Buyer B's shipments.
