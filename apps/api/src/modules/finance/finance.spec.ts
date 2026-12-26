import { createHmac } from 'node:crypto';
import {
  buildOrderCaptureLedgerEntries,
  buildRefundLedgerEntries,
  buildSettlementPayoutLedgerEntries,
  calculateCommissionPaise,
  resolveCommissionRule,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  type CommissionRuleCandidate,
} from './finance-rules';

describe('Finance Rules (Phase 11)', () => {
  it('resolves commission rule precedence SELLER > CATEGORY > GLOBAL', () => {
    const now = new Date();
    const rules: CommissionRuleCandidate[] = [
      {
        id: 'global',
        name: 'Global 10%',
        scope: 'GLOBAL',
        sellerId: null,
        categoryId: null,
        commissionType: 'PERCENTAGE',
        percentageBasisPoints: 1000,
        fixedAmountPaise: 0,
        effectiveFrom: new Date(now.getTime() - 10_000),
        priority: 100,
        isActive: true,
      },
      {
        id: 'category',
        name: 'Category 8%',
        scope: 'CATEGORY',
        sellerId: null,
        categoryId: 'cat1',
        commissionType: 'PERCENTAGE',
        percentageBasisPoints: 800,
        fixedAmountPaise: 0,
        effectiveFrom: new Date(now.getTime() - 10_000),
        priority: 100,
        isActive: true,
      },
      {
        id: 'seller',
        name: 'Seller 5%',
        scope: 'SELLER',
        sellerId: 's1',
        categoryId: null,
        commissionType: 'PERCENTAGE',
        percentageBasisPoints: 500,
        fixedAmountPaise: 0,
        effectiveFrom: new Date(now.getTime() - 10_000),
        priority: 100,
        isActive: true,
      },
    ];

    expect(resolveCommissionRule(rules, { sellerId: 's1', categoryId: 'cat1' })?.id).toBe('seller');
    expect(resolveCommissionRule(rules, { sellerId: 's2', categoryId: 'cat1' })?.id).toBe('category');
    expect(resolveCommissionRule(rules, { sellerId: 's2', categoryId: 'cat2' })?.id).toBe('global');
  });

  it('calculates percentage, fixed, and hybrid commissions in integer paise', () => {
    expect(
      calculateCommissionPaise(100000, {
        commissionType: 'PERCENTAGE',
        percentageBasisPoints: 1000,
        fixedAmountPaise: 0,
      }),
    ).toEqual({ commissionPaise: 10000, percentageBasisPoints: 1000 });

    expect(
      calculateCommissionPaise(50000, {
        commissionType: 'HYBRID',
        percentageBasisPoints: 1000,
        fixedAmountPaise: 500,
      }),
    ).toEqual({ commissionPaise: 5500, percentageBasisPoints: 1000 });
  });

  it('builds balanced double-entry ledger lines for the ₹1,500 multi-seller example', () => {
    const entries = buildOrderCaptureLedgerEntries({
      totalCapturedPaise: 150000,
      currency: 'INR',
      sellerShares: [
        { sellerId: 'sellerA', sellerPayablePaise: 90000, commissionPaise: 10000 },
        { sellerId: 'sellerB', sellerPayablePaise: 45000, commissionPaise: 5000 },
      ],
    });
    const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
    const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
    expect(debits).toBe(150000);
    expect(credits).toBe(150000);
  });

  it('rejects unbalanced order capture ledger entries', () => {
    expect(() =>
      buildOrderCaptureLedgerEntries({
        totalCapturedPaise: 150000,
        currency: 'INR',
        sellerShares: [{ sellerId: 'sellerA', sellerPayablePaise: 80000, commissionPaise: 10000 }],
      }),
    ).toThrow(/Unbalanced ledger transaction/);
  });

  it('builds balanced refund and settlement payout entries', () => {
    const refund = buildRefundLedgerEntries({
      totalRefundPaise: 50000,
      sellerId: 'sellerB',
      sellerAdjustmentPaise: 45000,
      commissionReversalPaise: 5000,
      currency: 'INR',
    });
    expect(refund).toHaveLength(3);

    const payout = buildSettlementPayoutLedgerEntries({
      sellerId: 'sellerA',
      netPayablePaise: 90000,
      currency: 'INR',
    });
    expect(payout).toHaveLength(2);
  });

  it('verifies Razorpay checkout and raw-body webhook HMAC-SHA256 signatures in constant time', () => {
    const keySecret = 'test_key_secret_12345';
    const orderId = 'order_test_001';
    const paymentId = 'pay_test_001';
    const validSig = createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');

    expect(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: validSig, keySecret })).toBe(true);
    expect(verifyRazorpayPaymentSignature({ orderId, paymentId, signature: '0'.repeat(64), keySecret })).toBe(false);

    const webhookSecret = 'test_webhook_secret_98765';
    const rawBody = Buffer.from('{"event":"payment.captured","payload":{}}', 'utf8');
    const validWhSig = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    expect(verifyRazorpayWebhookSignature({ rawBody, signature: validWhSig, webhookSecret })).toBe(true);
    expect(verifyRazorpayWebhookSignature({ rawBody: Buffer.from('{}'), signature: validWhSig, webhookSecret })).toBe(false);
  });
});
