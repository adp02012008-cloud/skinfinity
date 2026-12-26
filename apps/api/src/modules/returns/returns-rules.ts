import { randomBytes } from 'node:crypto';
import { assertNonNegativeIntegerPaise } from '../../database/utils/money.util';

export const ALLOWED_RETURN_TRANSITIONS: Record<string, readonly string[]> = {
  REQUESTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PICKUP_SCHEDULED', 'RECEIVED', 'COMPLETED', 'CANCELLED'],
  PICKUP_SCHEDULED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: ['INSPECTED'],
  INSPECTED: ['COMPLETED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertValidReturnTransition(currentStatus: string, nextStatus: string): boolean {
  const allowed = ALLOWED_RETURN_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}

export function generateReturnNumber(prefix = 'SKF-RET'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateTicketNumber(prefix = 'SKF-TKT'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateDisputeNumber(prefix = 'SKF-DSP'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * Validates partial return quantity against remaining returnable quantity.
 */
export function validateReturnQuantity(params: {
  purchasedQuantity: number;
  alreadyActiveOrCompletedQuantity: number;
  requestedQuantity: number;
}): { valid: boolean; reason?: string } {
  if (!Number.isInteger(params.requestedQuantity) || params.requestedQuantity < 1) {
    return { valid: false, reason: 'Return quantity must be a positive integer.' };
  }
  const remaining = params.purchasedQuantity - params.alreadyActiveOrCompletedQuantity;
  if (params.requestedQuantity > remaining) {
    return {
      valid: false,
      reason: `Requested ${params.requestedQuantity} unit(s), but only ${Math.max(0, remaining)} remain eligible for return.`,
    };
  }
  return { valid: true };
}

/**
 * Validates inspection split: sellable + unsellable must equal receivedQuantity,
 * and receivedQuantity may not exceed approvedQuantity.
 */
export function validateInspectionQuantities(params: {
  approvedQuantity: number;
  receivedQuantity: number;
  sellableQuantity: number;
  unsellableQuantity: number;
}): { valid: boolean; reason?: string } {
  if (params.receivedQuantity < 0 || params.sellableQuantity < 0 || params.unsellableQuantity < 0) {
    return { valid: false, reason: 'Inspection quantities must be non-negative integers.' };
  }
  if (params.receivedQuantity > params.approvedQuantity) {
    return { valid: false, reason: 'Received quantity cannot exceed approved return quantity.' };
  }
  if (params.sellableQuantity + params.unsellableQuantity !== params.receivedQuantity) {
    return {
      valid: false,
      reason: 'Sellable + unsellable quantities must equal received quantity.',
    };
  }
  return { valid: true };
}

/**
 * Computes deterministic cumulative partial refund value in integer paise from
 * purchase-time snapshots (never current listing price).
 *
 * Example: ₹100.00 (10000 paise) across 3 units returned 1 at a time:
 *   Unit 1: floor(10000*1/3) - 0    = 3333
 *   Unit 2: floor(10000*2/3) - 3333 = 3333
 *   Unit 3: floor(10000*3/3) - 6666 = 3334
 *   Total = 10000 paise (zero lost paise).
 */
export function calculatePartialRefundPaise(params: {
  lineTotalPaidPaise: number;
  purchasedQuantity: number;
  returnedQuantity: number;
  previouslyRefundedQuantity?: number;
}): number {
  assertNonNegativeIntegerPaise(params.lineTotalPaidPaise, 'lineTotalPaidPaise');
  if (params.purchasedQuantity <= 0 || params.returnedQuantity <= 0) return 0;
  const prevQty = Math.max(0, Math.min(params.previouslyRefundedQuantity ?? 0, params.purchasedQuantity));
  const nextQty = Math.min(prevQty + params.returnedQuantity, params.purchasedQuantity);
  const prevAllocated = Math.floor((params.lineTotalPaidPaise * prevQty) / params.purchasedQuantity);
  const nextAllocated = Math.floor((params.lineTotalPaidPaise * nextQty) / params.purchasedQuantity);
  return Math.max(0, nextAllocated - prevAllocated);
}
