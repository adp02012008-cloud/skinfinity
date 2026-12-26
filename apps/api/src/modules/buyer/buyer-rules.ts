export interface CandidateOffer {
  listingId: string;
  sellerId: string;
  sellerVerificationStatus: string;
  sellerAccountStatus: string;
  listingStatus: string;
  sellingPricePaise: number;
  mrpPaise: number;
  availableQuantity: number;
}

export function calculateDiscountPercent(sellingPricePaise: number, mrpPaise: number): number {
  if (
    !Number.isSafeInteger(sellingPricePaise) ||
    !Number.isSafeInteger(mrpPaise) ||
    mrpPaise <= 0 ||
    sellingPricePaise >= mrpPaise
  ) {
    return 0;
  }
  return Math.round(((mrpPaise - sellingPricePaise) / mrpPaise) * 100);
}

export function isSellerPubliclyEligible(seller: {
  verificationStatus: string;
  accountStatus: string;
}): boolean {
  return seller.verificationStatus === 'APPROVED' && seller.accountStatus === 'ACTIVE';
}

export function isProductPubliclyEligible(product: {
  approvalStatus: string;
}): boolean {
  return product.approvalStatus === 'APPROVED';
}

/**
 * Deterministically picks the best currently purchasable offer:
 * 1. Eligible approved/active seller + ACTIVE listing
 * 2. availableQuantity > 0 (never picks an out-of-stock cheaper offer!)
 * 3. Lowest sellingPricePaise
 * 4. Deterministic listingId tie-break
 */
export function selectBestAvailableOffer(offers: CandidateOffer[]): CandidateOffer | null {
  const purchasable = offers.filter(
    (offer) =>
      isSellerPubliclyEligible({
        verificationStatus: offer.sellerVerificationStatus,
        accountStatus: offer.sellerAccountStatus,
      }) &&
      offer.listingStatus === 'ACTIVE' &&
      offer.availableQuantity > 0,
  );

  if (purchasable.length === 0) {
    return null;
  }

  purchasable.sort((a, b) => {
    if (a.sellingPricePaise !== b.sellingPricePaise) {
      return a.sellingPricePaise - b.sellingPricePaise;
    }
    return a.listingId.localeCompare(b.listingId);
  });

  return purchasable[0];
}

export function buildPublicSellerProjection(seller: {
  _id: { toString(): string };
  storeName: string;
  storeSlug: string;
  description?: string;
  logoAssetId?: { toString(): string };
  bannerAssetId?: { toString(): string };
}) {
  return {
    id: seller._id.toString(),
    storeName: seller.storeName,
    storeSlug: seller.storeSlug,
    description: seller.description ?? '',
    logoUrl: seller.logoAssetId ? `/api/v1/files/public/${seller.logoAssetId.toString()}` : null,
    bannerUrl: seller.bannerAssetId ? `/api/v1/files/public/${seller.bannerAssetId.toString()}` : null,
  };
}

export function buildPublicProductProjection(product: {
  _id: { toString(): string };
  name: string;
  slug: string;
  shortDescription?: string;
  description: string;
  categoryId: { toString(): string };
  brandId?: { toString(): string };
  attributes?: Record<string, unknown>;
  imageAssetIds?: Array<{ toString(): string }>;
  averageRating?: number;
  reviewCount?: number;
  approvedAt?: Date;
}) {
  const images = (product.imageAssetIds ?? []).map((id) => `/api/v1/files/public/${id.toString()}`);
  return {
    id: product._id.toString(),
    name: product.name,
    slug: product.slug,
    shortDescription: product.shortDescription ?? '',
    description: product.description,
    categoryId: product.categoryId.toString(),
    brandId: product.brandId ? product.brandId.toString() : null,
    attributes: product.attributes ?? {},
    primaryImageUrl: images[0] ?? null,
    imageUrls: images,
    averageRating: product.averageRating ?? 0,
    reviewCount: product.reviewCount ?? 0,
    approvedAt: product.approvedAt?.toISOString() ?? null,
  };
}
