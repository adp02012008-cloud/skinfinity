# Skinfinity — Commerce Engine Architecture (Phase 10)

## Overview

Phase 10 implements the MongoDB-backed multi-vendor commerce engine across `apps/api`, `apps/buyer`, `apps/seller`, and `apps/admin` with strict **₹0 development budget** (no Redis, BullMQ, S3, or paid gateways).

```text
Buyer selects listing → MongoDB Cart → Checkout Quote (PIN serviceability, shipping, coupon)
→ Atomic Transactional Checkout (Idempotency-Key + Inventory Reservation)
→ Parent Order + Child Seller Orders + Pending Simulated Payment
→ Development Payment Simulator (SIMULATED_SUCCESS / FAILURE / PENDING / TIMEOUT)
→ Reservation Committed (reservedQuantity ↓, availableQuantity unchanged)
→ Seller Order Management (Accept / Reject / Pack) & Admin Monitoring
```

## Key Invariants

1. **Integer-paise arithmetic**: All monetary values (`unitSellingPricePaise`, `subtotalPaise`, `shippingPaise`, `allocatedDiscountPaise`, `grandTotalPaise`) are computed server-side in integer paise.
2. **Deterministic discount allocation**: Largest-remainder allocation in `commerce-rules.ts` guarantees `sum(itemDiscounts) === discountPaise` and `sum(sellerOrderTotals) === grandTotalPaise`.
3. **No overselling**: Checkout executes conditional `findOneAndUpdate({ listingId, availableQuantity: { $gte: qty } }, { $inc: { availableQuantity: -qty, reservedQuantity: +qty } })` inside a MongoDB transaction.
4. **No double-decrement on payment confirmation**: Confirmation decrements `reservedQuantity` only.
5. **Idempotency**: `POST /api/v1/checkout` requires `Idempotency-Key` header, persisted uniquely per buyer in `payments.idempotencyKey`.
6. **Production safety**: `ENABLE_PAYMENT_SIMULATOR=true` is rejected at startup when `NODE_ENV=production`.
7. **Manual reservation expiry**: `pnpm inventory:expire-reservations` idempotently expires overdue `ACTIVE` reservations, restores `availableQuantity`, and cancels unpaid orders. No TTL auto-deletion is used.

## Deferred to Future Phases

- **Phase 11**: Real payment gateway (Razorpay/Cashfree), webhooks, commission ledger, double-entry accounting, seller settlements.
- **Phase 12**: Seller-managed shipment creation, courier tracking, delivery confirmation.
- **Phase 13**: Item-level returns, reverse logistics, real refunds, support tickets.
- **Phase 14**: Full reliable background job worker infrastructure & external email/SMS notifications.
