# Transactions & Data Consistency

- Reusable `TransactionService` (`apps/api/src/database/transaction.service.ts`) wraps MongoDB sessions with snapshot readConcern, majority writeConcern, automatic abort on error, and retry logic for `TransientTransactionError` / `UnknownTransactionCommitResult`.
- **Critical boundaries:** Inventory reservation, parent/seller order creation, order confirmation, reservation release, double-entry ledger posting, refund recording, settlement processing, and outbox event writes.
- **External gateway rule:** Never call Razorpay/Cashfree inside an open MongoDB transaction.
- **Inventory concurrency:** Atomic conditional update (`availableQuantity: { $gte: qty }`) ensures stock can never go negative.
