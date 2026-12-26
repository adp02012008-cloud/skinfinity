# Database Security & Data Classification

- **Password hashes & secrets:** `select: false` on `users.passwordHash`, `sessions.refreshTokenHash`, `password_reset_tokens.tokenHash`, `sellers.gstin`, `sellers.pan`.
- **Query safety:** `assertValidObjectId` and `assertNoMongoOperators` prevent ObjectId crashes and `$`/`.` operator injection.
- **URI redaction:** `redactMongoUri()` ensures credentials are never printed to logs.
- **Isolation:** Separate databases (`skinfinity_dev`, `skinfinity_test`, `skinfinity_prod`) with least-privilege Atlas users.

## Data Classification

| Class | Examples |
|---|---|
| Public | Approved products, categories, verified brands, public store info |
| Buyer-Private | Addresses, carts, wishlists, orders, returns, support tickets |
| Seller-Private | Seller listings, inventory, seller orders, settlements, serviceability |
| Admin-Only | Audit logs, jobs, outbox, internal support notes (`isInternalNote: true`), settings |
| Financial | Payments, refunds, ledger transactions/entries, settlements, invoices |
| Sensitive KYC | `seller_documents`, `sellers.gstin`, `sellers.pan` |
| Auth Secrets | `passwordHash`, `refreshTokenHash`, `tokenHash` |
