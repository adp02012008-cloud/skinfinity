# Master Development Plan

1. Phase 1 — Software Installation and Account Creation
2. Phase 2 — Monorepo and Project Foundation
3. Phase 3 — MongoDB Database Design and Mongoose Schemas
4. Phase 4 — NestJS Backend Foundation
5. Phase 5 — Authentication and Security
6. Phase 6 — MongoDB File Storage System (GridFS)
7. Phase 7 — Seller Website
8. Phase 8 — Admin Website
9. Phase 9 — Buyer Website
10. Phase 10 — Cart, Inventory and Multi-Seller Orders
11. Phase 11 — Payments, Commissions and Settlements
12. Phase 12 — Seller-Managed Delivery
13. Phase 13 — Returns, Refunds and Support
14. Phase 14 — Notifications and Background Processing
15. Phase 15 — UI/UX and Responsive Design
16. Phase 16 — Testing and Quality Assurance
17. Phase 17 — GitHub Configuration
18. Phase 18 — Website Deployment
19. Phase 19 — Android Application Conversion (Capacitor)
20. Phase 20 — Google Play Store Publication
21. Phase 21 — Production Readiness and Future Scaling

## Permanent Development Standards

- [UX & Automation Standards](UX_AND_AUTOMATION_STANDARDS.md) — mandatory principle: *"The system handles complexity. The user performs only necessary actions."*
- [UX & Automation Audit (Phase 19.8B.5)](UX_AUTOMATION_AUDIT.md) — audit of removed manual inputs, automated backend SKU generation, legacy compatibility check, and deferred items.


- **Phase 19.8B.5 — Sub-batch D6 (Admin Portal UX & Verification):** Completed (`tests/e2e/admin-operations-ux.spec.ts`: **3/3 passed**, real TOTP MFA, 0 Axe violations; sidebar navigation completed, Admin support thread + internal note isolation wired, CSV formula injection escaped).

- **Phase 19.8B.5 — Sub-batch D7 (Shared Navigation, Notifications, A11y & Mobile):** Completed (`tests/e2e/shared-navigation-notifications-ux.spec.ts`: **2/2 passed**, 0 Axe violations, 0 overflow across 6 viewports; duplicate `/notifications` route removed, shared `NotificationList` contrast fixed, both Buyer & Seller APKs rebuilt).

- **Phase 19.8B.5 — Sub-batch D8 (Final Batch D Verification & Audit Closure):** Completed (**112** routes inventoried: Buyer 40 / Seller 35 / Admin 37; **8/8 Playwright E2E suites — 22/22 tests passed**, 0 failed, 0 skipped, 0 Axe violations; `pnpm build` 9/9, `typecheck`/`lint`/`test` 14/14, `audit --prod` 0 vulns). **Batch D is closed.** Remaining stress/fault-injection items tracked for **Batch F / Phase 19.9**; physical Android testing tracked for **Batch G**.

- **Phase 19.8B.5 — Batch E (Safe Orphan File Cleanup & Storage Management):** Completed (nested variant revision & `credit_notes` reference checks added, 7-day retention + 50-item batch + `dryRun: true` default + exclusive atomic `DELETION_PENDING` claim + fail-closed error handling; **13/13** MongoDB-backed safety tests passed on `skinfinity_test`; read-only `skinfinity_staging` dry-run confirmed `11` active assets / `724,372` bytes / `3` protected / `8` within retention / `0` orphans / `0` deletions). Automatic physical deletion remains disabled.
