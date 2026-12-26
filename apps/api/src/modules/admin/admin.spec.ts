import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  assertCanSuspendAdmin,
  assertNoCircularCategory,
  assertSafeSettingKey,
  assertSellerEligibleForApproval,
  calculateCommissionPreview,
  sanitizeCsvCell,
} from './admin-rules';

describe('Phase 8 admin marketplace rules', () => {
  it('calculates integer paise commission previews accurately', () => {
    expect(calculateCommissionPreview({ sellingPricePaise: 100000, percentageBasisPoints: 1000 })).toEqual({
      sellingPricePaise: 100000,
      commissionPaise: 10000,
      sellerNetBeforeAdjustmentsPaise: 90000,
    });
    expect(calculateCommissionPreview({ sellingPricePaise: 50000, percentageBasisPoints: 1000, fixedAmountPaise: 500 })).toEqual({
      sellingPricePaise: 50000,
      commissionPaise: 5500,
      sellerNetBeforeAdjustmentsPaise: 44500,
    });
  });

  it('prevents circular category hierarchies', () => {
    expect(() => assertNoCircularCategory('cat-a', 'cat-a', [])).toThrow(BadRequestException);
    expect(() => assertNoCircularCategory('cat-a', 'cat-b', ['cat-a'])).toThrow(BadRequestException);
    expect(() => assertNoCircularCategory('cat-c', 'cat-b', ['cat-a'])).not.toThrow();
  });

  it('protects the last active SUPER_ADMIN from suspension', () => {
    expect(() => assertCanSuspendAdmin(['SUPER_ADMIN'], 1)).toThrow(BadRequestException);
    expect(() => assertCanSuspendAdmin(['SUPER_ADMIN'], 2)).not.toThrow();
    expect(() => assertCanSuspendAdmin(['PRODUCT_ADMIN'], 1)).not.toThrow();
  });

  it('blocks secret-like keys in marketplace settings', () => {
    expect(() => assertSafeSettingKey('jwt_access_secret')).toThrow(ForbiddenException);
    expect(() => assertSafeSettingKey('mongodb_uri')).toThrow(ForbiddenException);
    expect(() => assertSafeSettingKey('marketplace.default_commission_bps')).not.toThrow();
  });

  it('neutralizes CSV formula injection', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('normal value')).toBe('"normal value"');
  });

  it('validates seller verification approval transitions', () => {
    expect(() => assertSellerEligibleForApproval('PENDING')).not.toThrow();
    expect(() => assertSellerEligibleForApproval('UNDER_REVIEW')).not.toThrow();
    expect(() => assertSellerEligibleForApproval('DRAFT')).toThrow(BadRequestException);
    expect(() => assertSellerEligibleForApproval('APPROVED')).toThrow(BadRequestException);
  });
});
