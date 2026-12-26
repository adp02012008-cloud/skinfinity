import {
  buildPublicSellerProjection,
  calculateDiscountPercent,
  isProductPubliclyEligible,
  isSellerPubliclyEligible,
  selectBestAvailableOffer,
} from './buyer-rules';

describe('Phase 9 buyer catalogue & offer rules', () => {
  it('calculates valid discounts and never invents fake discounts', () => {
    expect(calculateDiscountPercent(75000, 100000)).toBe(25);
    expect(calculateDiscountPercent(100000, 100000)).toBe(0);
    expect(calculateDiscountPercent(120000, 100000)).toBe(0);
    expect(calculateDiscountPercent(50000, 0)).toBe(0);
  });

  it('selects the cheapest in-stock eligible seller offer (skips out-of-stock cheaper offer)', () => {
    const selected = selectBestAvailableOffer([
      {
        listingId: 'l-cheap-oos',
        sellerId: 's-1',
        sellerVerificationStatus: 'APPROVED',
        sellerAccountStatus: 'ACTIVE',
        listingStatus: 'ACTIVE',
        sellingPricePaise: 34900,
        mrpPaise: 50000,
        availableQuantity: 0,
      },
      {
        listingId: 'l-best',
        sellerId: 's-2',
        sellerVerificationStatus: 'APPROVED',
        sellerAccountStatus: 'ACTIVE',
        listingStatus: 'ACTIVE',
        sellingPricePaise: 37900,
        mrpPaise: 50000,
        availableQuantity: 8,
      },
      {
        listingId: 'l-higher',
        sellerId: 's-3',
        sellerVerificationStatus: 'APPROVED',
        sellerAccountStatus: 'ACTIVE',
        listingStatus: 'ACTIVE',
        sellingPricePaise: 39900,
        mrpPaise: 50000,
        availableQuantity: 12,
      },
      {
        listingId: 'l-suspended',
        sellerId: 's-4',
        sellerVerificationStatus: 'APPROVED',
        sellerAccountStatus: 'SUSPENDED',
        listingStatus: 'ACTIVE',
        sellingPricePaise: 19900,
        mrpPaise: 50000,
        availableQuantity: 50,
      },
    ]);

    expect(selected?.listingId).toBe('l-best');
    expect(selected?.sellingPricePaise).toBe(37900);
  });

  it('enforces public eligibility checks and strips private seller fields', () => {
    expect(isProductPubliclyEligible({ approvalStatus: 'APPROVED' })).toBe(true);
    expect(isProductPubliclyEligible({ approvalStatus: 'PENDING_APPROVAL' })).toBe(false);
    expect(isSellerPubliclyEligible({ verificationStatus: 'APPROVED', accountStatus: 'ACTIVE' })).toBe(true);
    expect(isSellerPubliclyEligible({ verificationStatus: 'PENDING', accountStatus: 'ACTIVE' })).toBe(false);
    expect(isSellerPubliclyEligible({ verificationStatus: 'APPROVED', accountStatus: 'SUSPENDED' })).toBe(false);

    const projection = buildPublicSellerProjection({
      _id: { toString: () => 'seller-1' },
      storeName: 'Glow Studio',
      storeSlug: 'glow-studio',
      description: 'Original beauty store',
    });
    expect(projection).not.toHaveProperty('gstin');
    expect(projection).not.toHaveProperty('pan');
    expect(projection).not.toHaveProperty('ownerUserId');
  });
});
