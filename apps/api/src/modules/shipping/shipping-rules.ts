import { randomBytes } from 'node:crypto';

export const ALLOWED_SHIPMENT_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['PACKING', 'READY_TO_SHIP', 'CANCELLED'],
  PACKING: ['READY_TO_SHIP', 'CANCELLED'],
  READY_TO_SHIP: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED', 'RETURNED'],
  FAILED: ['OUT_FOR_DELIVERY', 'IN_TRANSIT', 'DELIVERED', 'RETURNED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export function assertValidShipmentTransition(currentStatus: string, nextStatus: string): boolean {
  const allowed = ALLOWED_SHIPMENT_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}

export function generateShipmentNumber(prefix = 'SKF-SHP'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

/**
 * Validates optional external tracking URLs.
 * Only HTTPS URLs without embedded credentials are permitted; rejects javascript:, data:, file:, http:, user:pass@, and malformed URLs.
 */
export function isSafeTrackingUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' || !parsed.hostname) return false;
    if (parsed.username !== '' || parsed.password !== '') return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates item allocation so active shipments never exceed purchased seller-order quantities.
 */
export function validateShipmentAllocation(params: {
  purchasedByListing: Map<string, number>;
  alreadyAllocatedByListing: Map<string, number>;
  requestedItems: Array<{ listingId: string; quantity: number }>;
}): { valid: boolean; reason?: string } {
  if (params.requestedItems.length === 0) {
    return { valid: false, reason: 'At least one item is required for shipment creation.' };
  }
  const seen = new Set<string>();
  for (const req of params.requestedItems) {
    if (seen.has(req.listingId)) {
      return { valid: false, reason: `Duplicate listing ${req.listingId} in shipment request.` };
    }
    seen.add(req.listingId);
    if (!Number.isInteger(req.quantity) || req.quantity < 1) {
      return { valid: false, reason: 'Shipment item quantity must be a positive integer.' };
    }
    const purchased = params.purchasedByListing.get(req.listingId);
    if (purchased === undefined) {
      return { valid: false, reason: `Listing ${req.listingId} does not belong to this seller order.` };
    }
    const allocated = params.alreadyAllocatedByListing.get(req.listingId) ?? 0;
    const remaining = purchased - allocated;
    if (req.quantity > remaining) {
      return {
        valid: false,
        reason: `Requested ${req.quantity} unit(s) for listing ${req.listingId}, but only ${Math.max(0, remaining)} remain unshipped.`,
      };
    }
  }
  return { valid: true };
}
