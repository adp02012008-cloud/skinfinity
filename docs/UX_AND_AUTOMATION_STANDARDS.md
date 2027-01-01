# Skinfinity — UX & Automation Standards

> **Permanent Principle:** *The system handles complexity. The user performs only necessary actions.*

These standards apply permanently to every existing and future feature across:
- **Sk infinity** (Buyer website & Android app)
- **Skinfinity Seller Centre** (Seller website & Android app)
- **Skinfinity Admin Portal** (Web-only)
- **Central NestJS API & MongoDB database**

## Core Rules

1. **Ask users only for genuinely necessary information.**
   - Never require buyers, sellers, or administrators to enter MongoDB ObjectIds, internal slugs, or technical identifiers.
2. **Automatically generate technical identifiers on the backend.**
   - Seller SKUs are generated **exclusively by the backend** using an atomic MongoDB sequence (`counters` collection) + readable category/product/variant abbreviations (e.g., `ELE-HP-00001`, `FAS-TS-BLK-M-00002`).
   - SKUs are **globally unique**, **immutable after assignment**, and **read-only** everywhere in the UI.
   - Before creation, show: `"SKU will be assigned automatically."`
   - Never rely on collection counts, timestamps, or client-side random strings for identifiers.
3. **Automatically calculate derived values.**
   - Discounts (`% off`), order subtotals, shipping totals, commissions, available stock (`onHand - reserved`), and status summaries are calculated by the system.
4. **Prefill previously available information & eliminate duplicate entry.**
   - Reuse saved addresses, delivery PIN rules, seller profile info, and product attributes wherever appropriate.
5. **Minimize unnecessary navigation and clicks.**
   - Routine management (pricing, stock, status, revisions) lives inside the product workspace; dedicated Listings and Inventory pages remain optional bulk-management tools.
6. **Use searchable selections and plain language.**
   - Avoid developer jargon, raw enum codes in user copy where plain text helps, and literal `"null"`/`"undefined"` strings.
7. **Provide immediate field-level validation & preserve input on errors.**
   - Never wipe user-entered form data on validation or auth failure. Maintain automatic single-flight token refresh and seller-scoped draft recovery.
8. **Maintain security, moderation, and financial controls.**
   - Simplicity never removes RBAC, seller isolation, approval gates, inventory reservation guards, or audit logging.
   - Never fabricate commercial data (prices, stock, descriptions, warranties) on the user's behalf.
9. **Consistent desktop and mobile behaviour.**
   - Sticky/independently scrollable desktop sidebars, collapsible mobile drawers, touch-friendly targets, safe-area padding, and no horizontal overflow.
10. **Honest status reporting.**
    - Never present deferred placeholders (e.g. Marketing Banners, Reports, Email/SMS, real KYC encryption) as completed features.
