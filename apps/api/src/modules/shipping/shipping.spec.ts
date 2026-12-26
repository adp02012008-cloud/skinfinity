import {
  assertValidShipmentTransition,
  generateShipmentNumber,
  isSafeTrackingUrl,
  validateShipmentAllocation,
} from './shipping-rules';

describe('Shipping Rules (Phase 12)', () => {
  it('validates allowed and disallowed shipment state transitions', () => {
    expect(assertValidShipmentTransition('PENDING', 'PACKING')).toBe(true);
    expect(assertValidShipmentTransition('PACKING', 'READY_TO_SHIP')).toBe(true);
    expect(assertValidShipmentTransition('READY_TO_SHIP', 'SHIPPED')).toBe(true);
    expect(assertValidShipmentTransition('SHIPPED', 'DELIVERED')).toBe(true);
    expect(assertValidShipmentTransition('SHIPPED', 'FAILED')).toBe(true);
    expect(assertValidShipmentTransition('FAILED', 'RETURNED')).toBe(true);
    expect(assertValidShipmentTransition('PENDING', 'DELIVERED')).toBe(false);
    expect(assertValidShipmentTransition('DELIVERED', 'CANCELLED')).toBe(false);
  });

  it('rejects unsafe tracking URLs and allows valid HTTPS links', () => {
    expect(isSafeTrackingUrl(undefined)).toBe(true);
    expect(isSafeTrackingUrl('')).toBe(true);
    expect(isSafeTrackingUrl('https://track.example.com/awb/12345')).toBe(true);
    expect(isSafeTrackingUrl('http://track.example.com/123')).toBe(false);
    expect(isSafeTrackingUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeTrackingUrl('data:text/html,hi')).toBe(false);
    expect(isSafeTrackingUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeTrackingUrl('https://user:pass@track.example.com/123')).toBe(false);
    expect(isSafeTrackingUrl('https://trusted.example.com@evil.example.com/phish')).toBe(false);
  });

  it('prevents overshipment across partial shipments', () => {
    const purchased = new Map([['L1', 3]]);
    const alreadyAllocated = new Map([['L1', 2]]);

    expect(
      validateShipmentAllocation({
        purchasedByListing: purchased,
        alreadyAllocatedByListing: alreadyAllocated,
        requestedItems: [{ listingId: 'L1', quantity: 1 }],
      }).valid,
    ).toBe(true);

    expect(
      validateShipmentAllocation({
        purchasedByListing: purchased,
        alreadyAllocatedByListing: alreadyAllocated,
        requestedItems: [{ listingId: 'L1', quantity: 2 }],
      }).valid,
    ).toBe(false);

    expect(
      validateShipmentAllocation({
        purchasedByListing: purchased,
        alreadyAllocatedByListing: new Map(),
        requestedItems: [{ listingId: 'OTHER', quantity: 1 }],
      }).valid,
    ).toBe(false);
  });

  it('generates unique-format shipment numbers', () => {
    expect(generateShipmentNumber()).toMatch(/^SKF-SHP-\d{6}-[A-F0-9]{6}$/);
  });
});
