# BATCH F — Verification & Reliability Backlog

**Created:** 2027-01-02  
**Baseline Commit:** `f630576`  
**Test Database:** `skinfinity_test` (strictly isolated; `skinfinity_staging` untouched)  
**Budget:** ₹0 · Live payments, refunds, and payouts disabled · Automatic orphan deletion disabled

| Group | Requirement | Existing Evidence | Missing Verification / Target | Severity | Status |
|---|---|---|---|---|---|
| **F1** | Seller onboarding & product management E2E | `seller-onboarding-product-ux.spec.ts` (2/2), `authenticated-variant-lifecycle.spec.ts` (1/1) | Outstanding onboarding and product-management browser workflows retained for F6/G | MEDIUM | **PARTIAL (F1)** |
| **F1** | Interrupted catalogue revision approval recovery | `approveProductRevision` atomic `APPROVING` claim + compensation; F1 inline script: `FAULT_ROLLBACK_*` (5/5 true), `CONCURRENT_APPROVE_SINGLE_WINNER` (`won: 1, lost: 1, finalVersion: 2`), `STALE_CATALOGUE_VERSION_BLOCKED` (true) | Actual process termination & restart recovery during revision approval; recovery of stuck `APPROVING` revisions | **CRITICAL** | **PARTIAL (F1)** |
| **F1** | Private file & revision image authorization | `GET /admin/revisions/:revisionId/images/:fileId` RBAC + F1 inline script: `KYC_REJECTED_AS_REV_IMAGE` (true), `CROSS_SELLER_IMAGE_THEFT_BLOCKED` (true) | Authorized Admin private revision image preview end-to-end verification | **CRITICAL** | **PARTIAL (F1)** |
| **F1** | Batch E storage attachment-vs-cleanup race safety | 13/13 Batch E + F1 inline script: `STORAGE_FAIL_CLOSED_PRESERVED` (true), `STORAGE_ATTACHMENT_WINS_RACE_PRESERVED` (true) | Cleanup-wins attachment race; synchronization across all file attachment paths; retention measured from file detachment; interrupted/partial GridFS deletion recovery | **CRITICAL** | **PARTIAL (F1)** |
| **F2** | Concurrent inventory reservations & overselling guard | `apps/api/test/f2-commerce-concurrency.integration.spec.ts` (14/14 PASS on `skinfinity_test`): `1u-10b` (`1` accepted, `9` rejected, `0` oversold), `5u-20b` (`5` accepted, `15` rejected, `0` oversold), `10u-50b` (`5` accepted, `45` rejected, `0` oversold, `5` avail + `5` reserved — Atlas M0 50-way WriteConflict ceiling), multi-variant isolation PASS | **CRITICAL** | **PASS (F2)** |
| **F2** | Inventory adjustment & reservation expiry recovery | Parallel `+2` (`10→30` exact movement deltas), reserved-stock guard (`avail=1, res=4`), checkout vs reduction race, idempotency incompatible reuse & `E11000` race fix, shipping fee change guard, multi-item rollback, concurrent expiry idempotency, paid-order protection | Optional `adjustInventory` `idempotencyKey` (not yet implemented) | HIGH | **PASS (F2)** |
| **F3** | Sandbox payment idempotency, callback replay & amount guard | `commerce.spec.ts`, D5 E2E | Duplicate callback, concurrent callbacks, amount mismatch | **CRITICAL** | PENDING (F3) |
| **F3** | Cancellation, return inspection, partial refund & ledger balance | Unit tests + D3/D5 E2E | Full debit===credit paise verification, duplicate refund guard | **CRITICAL** | PENDING (F3) |
| **F4** | Auth refresh concurrency & hosted HTTPS session restoration | D7/D8 local tests | Single-flight refresh race test, hosted HTTPS hard-refresh check | HIGH | PENDING (F4) |
| **F4** | Complete cross-role & cross-account authorization matrix | Spot checks in D3–D7 | Full role matrix across orders, files, support, finance | **CRITICAL** | PENDING (F4) |
| **F5** | Background-job lease fencing, retry & notification concurrency | `jobs.spec.ts` | Expired lease recovery, stale worker fencing, duplicate event dedup | HIGH | PENDING (F5) |
| **F6** | Consolidated Workflows A–E & full regression | 8/8 E2E suites (22/22) | Re-verify after any F1–F5 fixes | HIGH | PENDING (F6) |

## Intentionally Deferred Register (₹0 Budget)
- **`AUD-022`**: Email/SMS delivery for verification & self-service password reset (blocks public launch unless free SMTP/provider configured).
- **`AUD-023`**: Application-level KYC encryption at rest & malware scanning (blocks real KYC collection on public launch).
- Live Razorpay payments, refunds, Route transfers & real seller payouts (sandbox-only during staging).
- Android background push notifications (in-app MongoDB notifications active).
- Physical Android device verification (**Batch G**) & Google Play Console publication (**Phase 20**).
