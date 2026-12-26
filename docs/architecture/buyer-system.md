# Buyer System Architecture (Sk infinity)

- **Public Catalogue Rules:** Only `products.approvalStatus === 'APPROVED'`, `seller.verificationStatus === 'APPROVED'`, `seller.accountStatus === 'ACTIVE'`, and `seller_listings.listingStatus === 'ACTIVE'` are publicly discoverable.
- **Offer Selection:** `selectBestAvailableOffer()` skips out-of-stock cheaper offers and suspended sellers, deterministically selecting the lowest in-stock `sellingPricePaise`.
- **Safe Projections:** `buildPublicSellerProjection()` and `buildPublicProductProjection()` exclude PAN, GSTIN, owner ID, internal costs, moderation notes, and `reservedQuantity`.
- **Mobile / Capacitor Ready:** Sticky responsive header + bottom navigation (`Home`, `Categories`, `Wishlist`, `Cart`, `Account`).
- **SEO Limitation:** Because the storefront uses React + Vite SPA rendering, crawler-visible dynamic meta tags/sitemaps require pre-rendering or server metadata generation in a later deployment phase.
- **Deferred Modules:** Cart & multi-seller checkout (Phase 10), Payments (Phase 11), Delivery tracking (Phase 12), Returns/Reviews/Support (Phase 13).
