import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  assertBalancedLedgerEntries,
  assertNonNegativeIntegerPaise,
  assertPositiveIntegerPaise,
  calculateBasisPointsAmount,
  type LedgerEntryDraft,
} from '../../database/utils/money.util';

export interface CommissionRuleCandidate {
  id: string;
  name: string;
  scope: 'GLOBAL' | 'CATEGORY' | 'SELLER';
  sellerId: string | null;
  categoryId: string | null;
  commissionType: 'PERCENTAGE' | 'FIXED' | 'HYBRID';
  percentageBasisPoints: number;
  fixedAmountPaise: number;
  effectiveFrom: Date;
  effectiveTo?: Date;
  priority: number;
  isActive: boolean;
}

const SCOPE_PRECEDENCE: Record<CommissionRuleCandidate['scope'], number> = {
  SELLER: 3,
  CATEGORY: 2,
  GLOBAL: 1,
};

/**
 * Resolves the highest-precedence active commission rule:
 * SELLER > CATEGORY > GLOBAL, then lowest numeric `priority`.
 */
export function resolveCommissionRule(
  rules: CommissionRuleCandidate[],
  params: { sellerId: string; categoryId?: string | null; at?: Date },
): CommissionRuleCandidate | null {
  const now = (params.at ?? new Date()).getTime();
  const eligible = rules.filter((r) => {
    if (!r.isActive) return false;
    if (r.effectiveFrom.getTime() > now) return false;
    if (r.effectiveTo && r.effectiveTo.getTime() < now) return false;
    if (r.scope === 'SELLER') return r.sellerId === params.sellerId;
    if (r.scope === 'CATEGORY') return Boolean(params.categoryId) && r.categoryId === params.categoryId;
    return true;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const scopeDiff = SCOPE_PRECEDENCE[b.scope] - SCOPE_PRECEDENCE[a.scope];
    if (scopeDiff !== 0) return scopeDiff;
    return a.priority - b.priority;
  });
  return eligible[0];
}

export function calculateCommissionPaise(
  baseAmountPaise: number,
  rule: Pick<CommissionRuleCandidate, 'commissionType' | 'percentageBasisPoints' | 'fixedAmountPaise'> | null,
): { commissionPaise: number; percentageBasisPoints: number } {
  assertNonNegativeIntegerPaise(baseAmountPaise, 'baseAmountPaise');
  if (!rule || baseAmountPaise === 0) {
    return { commissionPaise: 0, percentageBasisPoints: 0 };
  }

  let commission = 0;
  if (rule.commissionType === 'PERCENTAGE' || rule.commissionType === 'HYBRID') {
    commission += calculateBasisPointsAmount(baseAmountPaise, rule.percentageBasisPoints);
  }
  if (rule.commissionType === 'FIXED' || rule.commissionType === 'HYBRID') {
    commission += rule.fixedAmountPaise;
  }

  // Commission may never exceed the calculation base
  commission = Math.min(commission, baseAmountPaise);
  return {
    commissionPaise: commission,
    percentageBasisPoints: rule.commissionType === 'FIXED' ? 0 : rule.percentageBasisPoints,
  };
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay checkout signature:
 * expected = HMAC_SHA256(keySecret, `${orderId}|${paymentId}`)
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  if (!params.orderId || !params.paymentId || !params.signature || !params.keySecret) {
    return false;
  }
  const expected = createHmac('sha256', params.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');
  return safeCompareHex(expected, params.signature);
}

/**
 * Constant-time HMAC-SHA256 verification for Razorpay webhooks over EXACT raw request bytes.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!params.rawBody || !params.signature || !params.webhookSecret) {
    return false;
  }
  const expected = createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  return safeCompareHex(expected, params.signature);
}

function safeCompareHex(expectedHex: string, receivedHex: string): boolean {
  try {
    const a = Buffer.from(expectedHex.toLowerCase(), 'utf8');
    const b = Buffer.from(receivedHex.trim().toLowerCase(), 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function generateFinanceRef(prefix: string): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export interface BalancedEntrySpec extends LedgerEntryDraft {
  accountCode: string;
  sellerId?: string | null;
}

/**
 * Builds balanced double-entry ledger lines for a captured multi-seller order:
 *   DEBIT  GATEWAY_CLEARING          totalCapturedPaise
 *   CREDIT SELLER_PAYABLE_<sellerId> sellerPayablePaise  (per seller)
 *   CREDIT COMMISSION_REVENUE        totalCommissionPaise
 */
export function buildOrderCaptureLedgerEntries(params: {
  totalCapturedPaise: number;
  currency: string;
  sellerShares: Array<{
    sellerId: string;
    sellerPayablePaise: number;
    commissionPaise: number;
  }>;
}): BalancedEntrySpec[] {
  assertPositiveIntegerPaise(params.totalCapturedPaise, 'totalCapturedPaise');
  const currency = params.currency.toUpperCase();
  const entries: BalancedEntrySpec[] = [
    {
      accountCode: `GATEWAY_CLEARING_${currency}`,
      sellerId: null,
      direction: 'DEBIT',
      amountPaise: params.totalCapturedPaise,
      currency,
    },
  ];

  let totalCommission = 0;
  for (const share of params.sellerShares) {
    assertNonNegativeIntegerPaise(share.sellerPayablePaise, 'sellerPayablePaise');
    assertNonNegativeIntegerPaise(share.commissionPaise, 'commissionPaise');
    if (share.sellerPayablePaise > 0) {
      entries.push({
        accountCode: `SELLER_PAYABLE_${share.sellerId.toUpperCase()}_${currency}`,
        sellerId: share.sellerId,
        direction: 'CREDIT',
        amountPaise: share.sellerPayablePaise,
        currency,
      });
    }
    totalCommission += share.commissionPaise;
  }

  if (totalCommission > 0) {
    entries.push({
      accountCode: `COMMISSION_REVENUE_${currency}`,
      sellerId: null,
      direction: 'CREDIT',
      amountPaise: totalCommission,
      currency,
    });
  }

  assertBalancedLedgerEntries(entries);
  return entries;
}

/**
 * Builds balanced reversing ledger lines for a confirmed refund:
 *   DEBIT  SELLER_PAYABLE_<sellerId> sellerAdjustmentPaise
 *   DEBIT  COMMISSION_REVENUE        commissionReversalPaise
 *   CREDIT GATEWAY_CLEARING          totalRefundPaise
 */
export function buildRefundLedgerEntries(params: {
  totalRefundPaise: number;
  sellerId: string | null;
  sellerAdjustmentPaise: number;
  commissionReversalPaise: number;
  currency: string;
}): BalancedEntrySpec[] {
  assertPositiveIntegerPaise(params.totalRefundPaise, 'totalRefundPaise');
  assertNonNegativeIntegerPaise(params.sellerAdjustmentPaise, 'sellerAdjustmentPaise');
  assertNonNegativeIntegerPaise(params.commissionReversalPaise, 'commissionReversalPaise');
  const currency = params.currency.toUpperCase();

  const entries: BalancedEntrySpec[] = [];
  if (params.sellerAdjustmentPaise > 0 && params.sellerId) {
    entries.push({
      accountCode: `SELLER_PAYABLE_${params.sellerId.toUpperCase()}_${currency}`,
      sellerId: params.sellerId,
      direction: 'DEBIT',
      amountPaise: params.sellerAdjustmentPaise,
      currency,
    });
  }
  if (params.commissionReversalPaise > 0) {
    entries.push({
      accountCode: `COMMISSION_REVENUE_${currency}`,
      sellerId: null,
      direction: 'DEBIT',
      amountPaise: params.commissionReversalPaise,
      currency,
    });
  }
  entries.push({
    accountCode: `GATEWAY_CLEARING_${currency}`,
    sellerId: null,
    direction: 'CREDIT',
    amountPaise: params.totalRefundPaise,
    currency,
  });

  assertBalancedLedgerEntries(entries);
  return entries;
}

export function buildSettlementPayoutLedgerEntries(params: {
  sellerId: string;
  netPayablePaise: number;
  currency: string;
}): BalancedEntrySpec[] {
  assertPositiveIntegerPaise(params.netPayablePaise, 'netPayablePaise');
  const currency = params.currency.toUpperCase();
  const entries: BalancedEntrySpec[] = [
    {
      accountCode: `SELLER_PAYABLE_${params.sellerId.toUpperCase()}_${currency}`,
      sellerId: params.sellerId,
      direction: 'DEBIT',
      amountPaise: params.netPayablePaise,
      currency,
    },
    {
      accountCode: `SETTLEMENT_CLEARING_${currency}`,
      sellerId: null,
      direction: 'CREDIT',
      amountPaise: params.netPayablePaise,
      currency,
    },
  ];
  assertBalancedLedgerEntries(entries);
  return entries;
}
