import {
  assertValidReturnTransition,
  calculatePartialRefundPaise,
  generateDisputeNumber,
  generateReturnNumber,
  generateTicketNumber,
  validateInspectionQuantities,
  validateReturnQuantity,
} from './returns-rules';

describe('Returns, Support & Disputes Rules (Phase 13)', () => {
  it('enforces valid return state transitions', () => {
    expect(assertValidReturnTransition('REQUESTED', 'APPROVED')).toBe(true);
    expect(assertValidReturnTransition('REQUESTED', 'REJECTED')).toBe(true);
    expect(assertValidReturnTransition('APPROVED', 'PICKUP_SCHEDULED')).toBe(true);
    expect(assertValidReturnTransition('PICKUP_SCHEDULED', 'RECEIVED')).toBe(true);
    expect(assertValidReturnTransition('RECEIVED', 'INSPECTED')).toBe(true);
    expect(assertValidReturnTransition('INSPECTED', 'COMPLETED')).toBe(true);
    expect(assertValidReturnTransition('REQUESTED', 'INSPECTED')).toBe(false);
    expect(assertValidReturnTransition('COMPLETED', 'CANCELLED')).toBe(false);
  });

  it('prevents over-returning across partial return requests', () => {
    expect(
      validateReturnQuantity({
        purchasedQuantity: 3,
        alreadyActiveOrCompletedQuantity: 2,
        requestedQuantity: 1,
      }).valid,
    ).toBe(true);

    expect(
      validateReturnQuantity({
        purchasedQuantity: 3,
        alreadyActiveOrCompletedQuantity: 2,
        requestedQuantity: 2,
      }).valid,
    ).toBe(false);
  });

  it('validates inspection sellable/unsellable split', () => {
    expect(
      validateInspectionQuantities({
        approvedQuantity: 3,
        receivedQuantity: 3,
        sellableQuantity: 1,
        unsellableQuantity: 2,
      }).valid,
    ).toBe(true);

    expect(
      validateInspectionQuantities({
        approvedQuantity: 2,
        receivedQuantity: 3,
        sellableQuantity: 2,
        unsellableQuantity: 1,
      }).valid,
    ).toBe(false);

    expect(
      validateInspectionQuantities({
        approvedQuantity: 3,
        receivedQuantity: 2,
        sellableQuantity: 1,
        unsellableQuantity: 2,
      }).valid,
    ).toBe(false);
  });

  it('calculates cumulative partial refunds with zero lost paise (₹100 / 3 = 33.33 + 33.33 + 33.34)', () => {
    expect(
      calculatePartialRefundPaise({
        lineTotalPaidPaise: 90000,
        purchasedQuantity: 2,
        returnedQuantity: 1,
      }),
    ).toBe(45000);

    const u1 = calculatePartialRefundPaise({ lineTotalPaidPaise: 10000, purchasedQuantity: 3, returnedQuantity: 1, previouslyRefundedQuantity: 0 });
    const u2 = calculatePartialRefundPaise({ lineTotalPaidPaise: 10000, purchasedQuantity: 3, returnedQuantity: 1, previouslyRefundedQuantity: 1 });
    const u3 = calculatePartialRefundPaise({ lineTotalPaidPaise: 10000, purchasedQuantity: 3, returnedQuantity: 1, previouslyRefundedQuantity: 2 });
    expect([u1, u2, u3]).toEqual([3333, 3333, 3334]);
    expect(u1 + u2 + u3).toBe(10000);
  });

  it('generates safe unique numbers for returns, tickets, and disputes', () => {
    expect(generateReturnNumber()).toMatch(/^SKF-RET-\d{6}-[A-F0-9]{6}$/);
    expect(generateTicketNumber()).toMatch(/^SKF-TKT-\d{6}-[A-F0-9]{6}$/);
    expect(generateDisputeNumber()).toMatch(/^SKF-DSP-\d{6}-[A-F0-9]{6}$/);
  });
});
