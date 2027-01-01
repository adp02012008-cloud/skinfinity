import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  assertCanRemoveOwner,
  assertListingActivatable,
  assertProductSubmittable,
  assertValidListingPricing,
  assertValidProductImageIds,
  assertValidSellerSlug,
  slugifyProductName,
} from './seller-rules';
import { SkuGeneratorService, abbreviateSegment, deriveCategoryCode, formatReadableSku } from './sku-generator.service';

describe('Phase 7 seller business rules', () => {
  it('validates storefront slugs and blocks reserved platform names', () => {
    expect(() => assertValidSellerSlug('glow-studio-india')).not.toThrow();
    expect(() => assertValidSellerSlug('admin')).toThrow(BadRequestException);
    expect(() => assertValidSellerSlug('skinfinity')).toThrow(BadRequestException);
    expect(() => assertValidSellerSlug('Bad Slug!')).toThrow(BadRequestException);
  });

  it('enforces integer paise pricing and sellingPrice <= MRP', () => {
    expect(() => assertValidListingPricing(29900, 49900)).not.toThrow();
    expect(() => assertValidListingPricing(59900, 49900)).toThrow(BadRequestException);
    expect(() => assertValidListingPricing(-100, 49900)).toThrow(BadRequestException);
    expect(() => assertValidListingPricing(299.5, 49900)).toThrow(BadRequestException);
  });

  it('prevents unapproved sellers from submitting products and invalid transitions', () => {
    expect(() => assertProductSubmittable('DRAFT', 'APPROVED')).not.toThrow();
    expect(() => assertProductSubmittable('REJECTED', 'APPROVED')).not.toThrow();
    expect(() => assertProductSubmittable('DRAFT', 'PENDING')).toThrow(ForbiddenException);
    expect(() => assertProductSubmittable('APPROVED', 'APPROVED')).toThrow(BadRequestException);
  });

  it('enforces listing activation rules', () => {
    expect(() => assertListingActivatable('APPROVED', 'ACTIVE', 'APPROVED')).not.toThrow();
    expect(() => assertListingActivatable('APPROVED', 'SUSPENDED', 'APPROVED')).toThrow(ForbiddenException);
    expect(() => assertListingActivatable('PENDING', 'ACTIVE', 'APPROVED')).toThrow(ForbiddenException);
    expect(() => assertListingActivatable('APPROVED', 'ACTIVE', 'PENDING_APPROVAL')).toThrow(BadRequestException);
  });

  it('protects the last active seller owner from removal', () => {
    expect(() => assertCanRemoveOwner('SELLER_STAFF', 1)).not.toThrow();
    expect(() => assertCanRemoveOwner('SELLER_OWNER', 2)).not.toThrow();
    expect(() => assertCanRemoveOwner('SELLER_OWNER', 1)).toThrow(BadRequestException);
  });

  it('generates clean product slugs', () => {
    expect(slugifyProductName('Vitamin C Face Serum (30ml)!')).toBe('vitamin-c-face-serum-30ml');
  });

  it('enforces max 5 unique product images and preserves ordering (Phase 19.6)', () => {
    const ids = ['id1', 'id2', 'id3', 'id4', 'id5'];
    expect(assertValidProductImageIds(undefined)).toEqual([]);
    expect(assertValidProductImageIds([])).toEqual([]);
    expect(assertValidProductImageIds(['imgB', 'imgA', 'imgC'])).toEqual(['imgB', 'imgA', 'imgC']);
    expect(assertValidProductImageIds(ids)).toEqual(ids);
    expect(() => assertValidProductImageIds([...ids, 'id6'])).toThrow(BadRequestException);
    expect(() => assertValidProductImageIds(['id1', 'id2', 'id1'])).toThrow(BadRequestException);
  });

  it('generates clean, readable, globally unique backend SKUs (Phase 19.8B.5)', () => {
    expect(deriveCategoryCode('Electronics')).toBe('ELE');
    expect(deriveCategoryCode('Home & Kitchen')).toBe('HOM');
    expect(deriveCategoryCode('Custom Gadgetry')).toBe('CG');
    expect(abbreviateSegment('Café Latte!! 2027', 3)).toBe('CL2');
    expect(
      formatReadableSku({ categoryName: 'Electronics', productName: 'Wireless Headphones', sequence: 1 }),
    ).toBe('ELE-WH-00001');
    expect(
      formatReadableSku({
        categoryName: 'Fashion',
        productName: 'Cotton T-Shirt',
        colour: 'Black',
        size: 'M',
        sequence: 42,
      }),
    ).toBe('FAS-CTS-BLA-M-00042');
    expect(
      formatReadableSku({
        categoryName: 'Home & Kitchen',
        productName: 'Water Bottle',
        weightOrVolume: '750ml',
        sequence: 7,
      }),
    ).toBe('HOM-WB-750ML-00007');
    expect(
      formatReadableSku({
        categoryName: 'Electronics',
        productName: 'Power Bank',
        sequence: 100000,
      }),
    ).toBe('ELE-PB-100000');
  });

  it('retries SKU generation only on duplicate sellerSku E11000 errors (Phase 19.8B.5)', async () => {
    const svc = new SkuGeneratorService();
    let seq = 0;
    svc.nextSequence = async () => ++seq;

    const seen: string[] = [];
    const result = await svc.withGeneratedSkuRetry(
      { categoryName: 'Electronics', productName: 'Wireless Headphones' },
      async (sku) => {
        seen.push(sku);
        if (seen.length === 1) {
          throw Object.assign(new Error('E11000 duplicate key error on sellerSku'), {
            code: 11000,
            keyPattern: { sellerSku: 1 },
          });
        }
        return sku;
      },
    );
    expect(seen).toEqual(['ELE-WH-00001', 'ELE-WH-00002']);
    expect(result).toBe('ELE-WH-00002');
  });
});
