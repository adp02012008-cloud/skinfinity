import { randomBytes } from 'node:crypto';
import {
  assertNonNegativeIntegerPaise,
  calculateBasisPointsAmount,
} from '../../database/utils/money.util';

export const ALLOWED_PARENT_ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PARTIALLY_FULFILLED', 'COMPLETED', 'PARTIALLY_CANCELLED', 'CANCELLED'],
  PARTIALLY_FULFILLED: ['COMPLETED', 'PARTIALLY_CANCELLED'],
  PARTIALLY_CANCELLED: ['PARTIALLY_FULFILLED', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const ALLOWED_SELLER_ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PACKING', 'CANCELLED'],
  PACKING: ['READY_TO_SHIP', 'CANCELLED'],
  READY_TO_SHIP: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function assertValidSellerOrderTransition(currentStatus: string, nextStatus: string): boolean {
  const allowed = ALLOWED_SELLER_ORDER_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}

export function assertValidParentOrderTransition(currentStatus: string, nextStatus: string): boolean {
  const allowed = ALLOWED_PARENT_ORDER_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}

export function deriveParentOrderStatus(sellerOrderStatuses: string[]): string {
  if (sellerOrderStatuses.length === 0) {
    return 'PENDING_PAYMENT';
  }
  const allCancelled = sellerOrderStatuses.every((s) => s === 'CANCELLED');
  if (allCancelled) {
    return 'CANCELLED';
  }
  const allDelivered = sellerOrderStatuses.every((s) => s === 'DELIVERED');
  if (allDelivered) {
    return 'COMPLETED';
  }
  const allPendingPayment = sellerOrderStatuses.every((s) => s === 'PENDING_PAYMENT');
  if (allPendingPayment) {
    return 'PENDING_PAYMENT';
  }
  const hasCancelled = sellerOrderStatuses.some((s) => s === 'CANCELLED');
  const activeStatuses = sellerOrderStatuses.filter((s) => s !== 'CANCELLED');
  const allActiveDelivered = activeStatuses.length > 0 && activeStatuses.every((s) => s === 'DELIVERED');
  if (hasCancelled && allActiveDelivered) {
    return 'COMPLETED';
  }
  if (hasCancelled) {
    return 'PARTIALLY_CANCELLED';
  }
  const hasFulfilmentProgress = sellerOrderStatuses.some((s) =>
    ['ACCEPTED', 'PACKING', 'READY_TO_SHIP', 'SHIPPED', 'DELIVERED'].includes(s),
  );
  if (hasFulfilmentProgress) {
    return 'PARTIALLY_FULFILLED';
  }
  return 'CONFIRMED';
}

export function generateOrderNumber(prefix = 'SKF'): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomPart = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
}

export function generateSellerOrderNumber(parentOrderNumber: string, index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  const suffix = index >= 26 ? `${letter}${Math.floor(index / 26)}` : letter;
  return `${parentOrderNumber}-${suffix}`;
}

export interface DiscountLineInput {
  key: string;
  lineSubtotalPaise: number;
  eligible: boolean;
}

/**
 * Deterministic proportional discount allocation using integer paise.
 * Remainder paise from floor division are distributed 1 paisa at a time to the
 * largest-remainder eligible lines (tie-broken by key order) so that:
 *   sum(allocated) === clampedTotalDiscount
 */
export function allocateDiscountPaise(
  lines: DiscountLineInput[],
  totalDiscountPaise: number,
): Map<string, number> {
  assertNonNegativeIntegerPaise(totalDiscountPaise, 'totalDiscountPaise');
  const result = new Map<string, number>();
  for (const line of lines) {
    assertNonNegativeIntegerPaise(line.lineSubtotalPaise, `lineSubtotalPaise(${line.key})`);
    result.set(line.key, 0);
  }

  const eligibleLines = lines.filter((l) => l.eligible && l.lineSubtotalPaise > 0);
  const eligibleTotal = eligibleLines.reduce((sum, l) => sum + l.lineSubtotalPaise, 0);
  if (eligibleTotal <= 0 || totalDiscountPaise <= 0) {
    return result;
  }

  const cappedDiscount = Math.min(totalDiscountPaise, eligibleTotal);
  const shares = eligibleLines.map((line, index) => {
    const exactNumerator = cappedDiscount * line.lineSubtotalPaise;
    const base = Math.floor(exactNumerator / eligibleTotal);
    const remainder = exactNumerator % eligibleTotal;
    return { key: line.key, index, base, remainder, max: line.lineSubtotalPaise };
  });

  let allocatedSum = shares.reduce((sum, s) => sum + s.base, 0);
  let remaining = cappedDiscount - allocatedSum;

  const sortedByRemainder = [...shares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  for (const entry of sortedByRemainder) {
    if (remaining <= 0) break;
    if (entry.base < entry.max) {
      entry.base += 1;
      remaining -= 1;
      allocatedSum += 1;
    }
  }

  for (const s of shares) {
    result.set(s.key, s.base);
  }
  return result;
}

export interface CouponCalculationInput {
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number; // integer paise for FIXED, basis points (1000 = 10%) OR percent (1-100) for PERCENTAGE
  minOrderAmountPaise: number;
  maxDiscountPaise?: number;
  eligibleSubtotalPaise: number;
}

/**
 * Computes coupon discount in integer paise.
 * For PERCENTAGE coupons, values <= 100 are treated as whole percentages (e.g., 10 = 10%)
 * and values > 100 are treated as basis points (e.g., 1250 = 12.50%).
 */
export function calculateCouponDiscountPaise(input: CouponCalculationInput): {
  valid: boolean;
  discountPaise: number;
  reason?: string;
} {
  assertNonNegativeIntegerPaise(input.eligibleSubtotalPaise, 'eligibleSubtotalPaise');
  if (input.eligibleSubtotalPaise <= 0) {
    return { valid: false, discountPaise: 0, reason: 'No eligible items for this coupon.' };
  }
  if (input.eligibleSubtotalPaise < input.minOrderAmountPaise) {
    return {
      valid: false,
      discountPaise: 0,
      reason: `Minimum eligible order amount is ₹${(input.minOrderAmountPaise / 100).toFixed(2)}.`,
    };
  }

  let discount = 0;
  if (input.discountType === 'FIXED') {
    discount = Math.min(input.discountValue, input.eligibleSubtotalPaise);
  } else {
    const bps = input.discountValue <= 100 ? input.discountValue * 100 : input.discountValue;
    discount = calculateBasisPointsAmount(input.eligibleSubtotalPaise, Math.min(bps, 10_000));
  }

  if (input.maxDiscountPaise !== undefined) {
    discount = Math.min(discount, input.maxDiscountPaise);
  }
  discount = Math.min(discount, input.eligibleSubtotalPaise);

  return { valid: discount > 0, discountPaise: discount };
}

export function calculateSellerShippingPaise(params: {
  sellerSubtotalPaise: number;
  shippingChargePaise: number;
  freeShippingThresholdPaise?: number;
}): number {
  assertNonNegativeIntegerPaise(params.sellerSubtotalPaise, 'sellerSubtotalPaise');
  assertNonNegativeIntegerPaise(params.shippingChargePaise, 'shippingChargePaise');
  if (
    params.freeShippingThresholdPaise !== undefined &&
    params.sellerSubtotalPaise >= params.freeShippingThresholdPaise
  ) {
    return 0;
  }
  return params.shippingChargePaise;
}
