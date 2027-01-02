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
| **F3** | Sandbox payment idempotency, callback replay & amount guard | `apps/api/test/f3-financial-integrity.integration.spec.ts` (8/8 PASS on `skinfinity_test`): failure→retry→capture (`1` captured, `2` attempts), webhook HMAC sig & `20` parallel replays (`1` new, `19` duplicate, `1` doc), `verifyGatewayPayment` txn/amount/cancelled guard | Live Razorpay gateway integration (sandbox-only during staging); dedicated `financial-lifecycle-integrity.spec.ts` browser E2E retained | **CRITICAL** | **PASS (F3 sandbox)** |
| **F3** | Cancellation, return inspection, partial refund & ledger balance | Deterministic qty `2` × ₹1,000 + ₹50 shipping @ 5% (`10,250` comm, `194,750` payable), partial return `100,000` (`5,000` prop. comm reversal, `95,000` seller debit, `99,750` rem. payable, `0` imbalance), concurrent `70k+70k` on `100k` (`1` doc = `70k`), settlement refund deduction (`94,750`) & concurrent double-settlement guard, unsellable `0` restock, `CAPTURED_WITHOUT_LEDGER` detection | Full process-crash fault injection mid-financial-tx; distinct-key concurrent refund stress | **CRITICAL** | **PASS (F3 core)** |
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
