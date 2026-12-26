# Skinfinity — Payment Gateway, Commission Ledger & Settlements (Phase 11)

## Architecture

- **Provider Abstraction:** `PaymentProviderAdapter` (`apps/api/src/modules/finance/providers/payment-provider.interface.ts`) with `RazorpayPaymentProvider` (native `fetch`, Test Mode `rzp_test_` enforced in `sandbox`).
- **Raw-Body Webhooks:** `apps/api/src/main.ts` preserves `req.rawBody` bytes inside `NestExpressApplication.useBodyParser('json', { verify })`. `POST /api/v1/webhooks/razorpay` verifies `x-razorpay-signature` via constant-time HMAC-SHA256 (`crypto.timingSafeEqual`) over raw bytes and deduplicates via `webhook_events` (`provider + providerEventId`).
- **Double-Entry Ledger:** Every transaction in `ledger_transactions` + `ledger_entries` enforces `totalDebits === totalCredits` per currency using integer paise (`assertBalancedLedgerEntries`) and unique `idempotencyKey`.
  - Capture: `DEBIT GATEWAY_CLEARING_INR` = `CREDIT SELLER_PAYABLE_<id>_INR` + `CREDIT COMMISSION_REVENUE_INR`.
  - Refund: `DEBIT SELLER_PAYABLE_<id>_INR` + `DEBIT COMMISSION_REVENUE_INR` = `CREDIT GATEWAY_CLEARING_INR`.
  - Settlement payout: `DEBIT SELLER_PAYABLE_<id>_INR` = `CREDIT SETTLEMENT_CLEARING_INR`.
- **Commission Precedence:** `SELLER` > `CATEGORY` > `GLOBAL`, then lowest numeric `priority`.
- **Settlement Safety:** Settlements start in `ON_HOLD` and only include `DELIVERED` seller orders. Unique index `uq_settlement_items_seller_order` prevents double settlement.
- **Reconciliation CLI:** `pnpm finance:check` verifies every ledger transaction balances per currency.

## Environment Safety

- `PAYMENT_MODE=sandbox` (default), `ENABLE_LIVE_PAYMENTS=false`, `ENABLE_LIVE_SETTLEMENTS=false`.
- `RAZORPAY_KEY_ID` must start with `rzp_test_` in sandbox mode; secrets stay backend-only.
- **Zero real money collected or transferred** during Phase 11.

## Razorpay Test Mode Setup (Manual)

1. Create a free Razorpay account → switch dashboard to **Test Mode**.
2. Generate Test API keys (`rzp_test_...` + secret) and a Webhook Secret.
3. Add them privately to `apps/api/.env` (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`). Never commit or share secrets.
4. For marketplace payouts, evaluate **Razorpay Route** (or Cashfree Easy Split) before commercial launch.
