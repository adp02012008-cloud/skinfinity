export const FILE_CATEGORIES = [
  'PRODUCT_IMAGE',
  'PRODUCT_VARIANT_IMAGE',
  'CATEGORY_IMAGE',
  'BRAND_LOGO',
  'SELLER_LOGO',
  'SELLER_BANNER',
  'PROMOTION_BANNER',
  'USER_PROFILE_IMAGE',
  'SELLER_KYC_DOCUMENT',
  'SELLER_BUSINESS_DOCUMENT',
  'SELLER_GST_DOCUMENT',
  'SELLER_PAN_DOCUMENT',
  'SELLER_ADDRESS_PROOF',
  'DELIVERY_PROOF',
  'RETURN_EVIDENCE',
  'DISPUTE_EVIDENCE',
  'SUPPORT_ATTACHMENT',
  'INVOICE_DOCUMENT',
] as const;

export type FileCategory = (typeof FILE_CATEGORIES)[number];

export const FILE_ACCESS_LEVELS = ['PUBLIC', 'PRIVATE', 'RESTRICTED'] as const;
export type FileAccessLevel = (typeof FILE_ACCESS_LEVELS)[number];

export const FILE_STATUSES = [
  'UPLOADING',
  'READY',
  'QUARANTINED',
  'FAILED',
  'DELETION_PENDING',
  'DELETED',
] as const;
export type FileStatus = (typeof FILE_STATUSES)[number];

export const IMAGE_CATEGORIES: readonly FileCategory[] = [
  'PRODUCT_IMAGE',
  'PRODUCT_VARIANT_IMAGE',
  'CATEGORY_IMAGE',
  'BRAND_LOGO',
  'SELLER_LOGO',
  'SELLER_BANNER',
  'PROMOTION_BANNER',
  'USER_PROFILE_IMAGE',
  'RETURN_EVIDENCE',
  'DELIVERY_PROOF',
];

export const PRIVATE_DOCUMENT_CATEGORIES: readonly FileCategory[] = [
  'SELLER_KYC_DOCUMENT',
  'SELLER_BUSINESS_DOCUMENT',
  'SELLER_GST_DOCUMENT',
  'SELLER_PAN_DOCUMENT',
  'SELLER_ADDRESS_PROOF',
  'INVOICE_DOCUMENT',
  'DISPUTE_EVIDENCE',
  'SUPPORT_ATTACHMENT',
];

export interface ImagePreset {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  maxInputBytes: number;
}

const MB = 1024 * 1024;

export const CATEGORY_MAX_BYTES: Record<FileCategory, number> = {
  PRODUCT_IMAGE: 2 * MB,
  PRODUCT_VARIANT_IMAGE: 2 * MB,
  CATEGORY_IMAGE: 2 * MB,
  BRAND_LOGO: 1 * MB,
  SELLER_LOGO: 1 * MB,
  SELLER_BANNER: 2 * MB,
  PROMOTION_BANNER: 2 * MB,
  USER_PROFILE_IMAGE: 1 * MB,
  SELLER_KYC_DOCUMENT: 5 * MB,
  SELLER_BUSINESS_DOCUMENT: 5 * MB,
  SELLER_GST_DOCUMENT: 5 * MB,
  SELLER_PAN_DOCUMENT: 5 * MB,
  SELLER_ADDRESS_PROOF: 5 * MB,
  DELIVERY_PROOF: 2 * MB,
  RETURN_EVIDENCE: 2 * MB,
  DISPUTE_EVIDENCE: 2 * MB,
  SUPPORT_ATTACHMENT: 2 * MB,
  INVOICE_DOCUMENT: 5 * MB,
};

export const IMAGE_PRESETS: Partial<Record<FileCategory, ImagePreset>> = {
  PRODUCT_IMAGE: { maxWidth: 1200, maxHeight: 1200, quality: 75, maxInputBytes: 2 * MB },
  PRODUCT_VARIANT_IMAGE: { maxWidth: 1200, maxHeight: 1200, quality: 75, maxInputBytes: 2 * MB },
  CATEGORY_IMAGE: { maxWidth: 600, maxHeight: 600, quality: 78, maxInputBytes: 2 * MB },
  BRAND_LOGO: { maxWidth: 400, maxHeight: 400, quality: 82, maxInputBytes: 1 * MB },
  SELLER_LOGO: { maxWidth: 400, maxHeight: 400, quality: 82, maxInputBytes: 1 * MB },
  SELLER_BANNER: { maxWidth: 1200, maxHeight: 400, quality: 78, maxInputBytes: 2 * MB },
  PROMOTION_BANNER: { maxWidth: 1200, maxHeight: 500, quality: 78, maxInputBytes: 2 * MB },
  USER_PROFILE_IMAGE: { maxWidth: 400, maxHeight: 400, quality: 80, maxInputBytes: 1 * MB },
  DELIVERY_PROOF: { maxWidth: 1200, maxHeight: 1200, quality: 75, maxInputBytes: 2 * MB },
  RETURN_EVIDENCE: { maxWidth: 1200, maxHeight: 1200, quality: 75, maxInputBytes: 2 * MB },
};

export const MAX_IMAGE_PIXELS = 20_000_000;
