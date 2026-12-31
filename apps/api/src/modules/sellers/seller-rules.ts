import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes';

export const RESERVED_SELLER_SLUGS = new Set([
  'admin',
  'api',
  'seller',
  'buyer',
  'store',
  'skinfinity',
  'support',
  'help',
  'login',
  'register',
  'settings',
  'dashboard',
]);

export function assertValidSellerSlug(slug: string): void {
  const normalized = slug.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized) || normalized.length < 3 || normalized.length > 100) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Store slug must contain only lowercase letters, numbers, and single hyphens (3-100 chars).',
    });
  }
  if (RESERVED_SELLER_SLUGS.has(normalized)) {
    throw new BadRequestException({
      code: ERROR_CODES.CONFLICT,
      message: 'This store slug is reserved by the platform.',
    });
  }
}

export function assertValidListingPricing(sellingPricePaise: number, mrpPaise: number): void {
  if (!Number.isSafeInteger(sellingPricePaise) || sellingPricePaise < 0) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Selling price must be a non-negative integer in paise.',
    });
  }
  if (!Number.isSafeInteger(mrpPaise) || mrpPaise < 0) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'MRP must be a non-negative integer in paise.',
    });
  }
  if (sellingPricePaise > mrpPaise) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Selling price cannot exceed MRP.',
    });
  }
}

export function assertProductSubmittable(status: string, sellerVerificationStatus: string): void {
  if (sellerVerificationStatus !== 'APPROVED') {
    throw new ForbiddenException({
      code: ERROR_CODES.FORBIDDEN,
      message: 'Your seller account must be approved before submitting products.',
    });
  }
  if (status !== 'DRAFT' && status !== 'REJECTED') {
    throw new BadRequestException({
      code: ERROR_CODES.INVALID_STATE_TRANSITION,
      message: `Cannot submit a product in status ${status}.`,
    });
  }
}

export function assertListingActivatable(
  sellerVerificationStatus: string,
  sellerAccountStatus: string,
  productApprovalStatus: string,
): void {
  if (sellerAccountStatus !== 'ACTIVE') {
    throw new ForbiddenException({
      code: ERROR_CODES.FORBIDDEN,
      message: 'Suspended or deactivated sellers cannot activate listings.',
    });
  }
  if (sellerVerificationStatus !== 'APPROVED') {
    throw new ForbiddenException({
      code: ERROR_CODES.FORBIDDEN,
      message: 'Seller verification must be APPROVED to activate listings.',
    });
  }
  if (productApprovalStatus !== 'APPROVED') {
    throw new BadRequestException({
      code: ERROR_CODES.INVALID_STATE_TRANSITION,
      message: 'Only APPROVED master products can have ACTIVE listings.',
    });
  }
}

export function assertCanRemoveOwner(currentRole: string, activeOwnerCount: number): void {
  if (currentRole === 'SELLER_OWNER' && activeOwnerCount <= 1) {
    throw new BadRequestException({
      code: ERROR_CODES.CONFLICT,
      message: 'Cannot remove or demote the last active seller owner.',
    });
  }
}

export const MAX_PRODUCT_IMAGES = 5;

export function assertValidProductImageIds(imageAssetIds: string[] | undefined): string[] {
  if (!imageAssetIds || imageAssetIds.length === 0) return [];
  if (imageAssetIds.length > MAX_PRODUCT_IMAGES) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: `A product can contain a maximum of ${MAX_PRODUCT_IMAGES} images. Received ${imageAssetIds.length}.`,
    });
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const id of imageAssetIds) {
    const normalized = id.trim();
    if (seen.has(normalized)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Duplicate product images are not allowed. Please remove duplicate entries.',
      });
    }
    seen.add(normalized);
    unique.push(normalized);
  }
  return unique;
}

export function slugifyProductName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 140);
}
