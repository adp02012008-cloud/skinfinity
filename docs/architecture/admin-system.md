# Admin System Architecture (Skinfinity Admin Portal)

- **Access Guard:** Every `/api/v1/admin/*` endpoint enforces `JwtAuthGuard` → `AdminAccessGuard` (verifies `portal === 'ADMIN'`, active DB user, active DB session, AND `session.mfaVerified === true`) → `PermissionsGuard`.
- **Seller Approval:** `PENDING` / `UNDER_REVIEW` → `APPROVED` / `REJECTED`; notifies seller and writes `AuditLog`.
- **Product Approval:** `PENDING_APPROVAL` → `APPROVED` (promotes `file_assets.accessLevel` to `PUBLIC` for product images!) or `REJECTED`.
- **Category & Brand Protection:** Prevents circular category trees and blocks deleting referenced categories.
- **Commission Rules:** Integer basis points (`1000 bps = 10%`) + integer paise fixed fees; preview calculator creates zero financial records.
- **Settings Guard:** Blocks secret-like keys (`secret`, `password`, `jwt`, `mongodb_uri`, `mfa_key`, `api_key`).
- **Deferred Modules:** Orders (Phase 10), Payments/Ledger/Settlements (Phase 11), Delivery (Phase 12), Returns/Refunds (Phase 13).
