import {
  allocateDiscountPaise,
  assertValidSellerOrderTransition,
  calculateCouponDiscountPaise,
  calculateSellerShippingPaise,
  deriveParentOrderStatus,
  generateOrderNumber,
  generateSellerOrderNumber,
} from './commerce-rules';

describe('Commerce Rules (Phase 10)', () => {
  it('reconciles multi-seller fixture using integer paise and deterministic discount allocation', () => {
    // Seller A: Product 1 (399 x 2 = 798), Product 2 (249 x 1 = 249) => 1047, Shipping 50
    // Seller B: Product 3 (599 x 1 = 599) => 599, Shipping 40
    // Coupon: ₹100 (10000 paise)
    const p1 = 39900 * 2;
    const p2 = 24900;
    const p3 = 59900;
    const subtotal = p1 + p2 + p3;
    const shippingA = calculateSellerShippingPaise({ sellerSubtotalPaise: p1 + p2, shippingChargePaise: 5000 });
    const shippingB = calculateSellerShippingPaise({ sellerSubtotalPaise: p3, shippingChargePaise: 4000 });

    const allocated = allocateDiscountPaise(
      [
        { key: 'p1', lineSubtotalPaise: p1, eligible: true },
        { key: 'p2', lineSubtotalPaise: p2, eligible: true },
        { key: 'p3', lineSubtotalPaise: p3, eligible: true },
      ],
      10000,
    );

    const sumDiscount = Array.from(allocated.values()).reduce((a, b) => a + b, 0);
    expect(subtotal).toBe(164600);
    expect(shippingA + shippingB).toBe(9000);
    expect(sumDiscount).toBe(10000);

    const sellerATotal = p1 + p2 - (allocated.get('p1')! + allocated.get('p2')!) + shippingA;
    const sellerBTotal = p3 - allocated.get('p3')! + shippingB;
    const grandTotal = subtotal - 10000 + shippingA + shippingB;

    expect(sellerATotal + sellerBTotal).toBe(grandTotal);
    expect(grandTotal).toBe(163600);
  });

  it('enforces coupon min order, max cap, and fixed/percentage rules', () => {
    expect(
      calculateCouponDiscountPaise({
        discountType: 'FIXED',
        discountValue: 10000,
        minOrderAmountPaise: 50000,
        eligibleSubtotalPaise: 40000,
      }).valid,
    ).toBe(false);

    expect(
      calculateCouponDiscountPaise({
        discountType: 'PERCENTAGE',
        discountValue: 20, // 20%
        minOrderAmountPaise: 50000,
        maxDiscountPaise: 15000,
        eligibleSubtotalPaise: 100000,
      }),
    ).toEqual({ valid: true, discountPaise: 15000 });
  });

  it('applies free shipping threshold cleanly', () => {
    expect(
      calculateSellerShippingPaise({
        sellerSubtotalPaise: 50000,
        shippingChargePaise: 5000,
        freeShippingThresholdPaise: 50000,
      }),
    ).toBe(0);
    expect(
      calculateSellerShippingPaise({
        sellerSubtotalPaise: 49999,
        shippingChargePaise: 5000,
        freeShippingThresholdPaise: 50000,
      }),
    ).toBe(5000);
  });

  it('derives parent order status accurately when one seller order is cancelled', () => {
    expect(deriveParentOrderStatus(['PENDING_PAYMENT', 'PENDING_PAYMENT'])).toBe('PENDING_PAYMENT');
    expect(deriveParentOrderStatus(['CONFIRMED', 'CONFIRMED'])).toBe('CONFIRMED');
    expect(deriveParentOrderStatus(['CONFIRMED', 'CANCELLED'])).toBe('PARTIALLY_CANCELLED');
    expect(deriveParentOrderStatus(['CANCELLED', 'CANCELLED'])).toBe('CANCELLED');
    expect(deriveParentOrderStatus(['ACCEPTED', 'CONFIRMED'])).toBe('PARTIALLY_FULFILLED');
    expect(deriveParentOrderStatus(['DELIVERED', 'DELIVERED'])).toBe('COMPLETED');
  });

  it('blocks invalid seller order state transitions', () => {
    expect(assertValidSellerOrderTransition('PENDING_PAYMENT', 'ACCEPTED')).toBe(false);
    expect(assertValidSellerOrderTransition('CONFIRMED', 'ACCEPTED')).toBe(true);
    expect(assertValidSellerOrderTransition('ACCEPTED', 'PACKING')).toBe(true);
    expect(assertValidSellerOrderTransition('DELIVERED', 'CANCELLED')).toBe(false);
  });

  it('generates safe unique order numbers', () => {
    const parent = generateOrderNumber();
    const childA = generateSellerOrderNumber(parent, 0);
    const childB = generateSellerOrderNumber(parent, 1);
    expect(parent).toMatch(/^SKF-\d{6}-[A-F0-9]{6}$/);
    expect(childA).toBe(`${parent}-A`);
    expect(childB).toBe(`${parent}-B`);
  });
});
