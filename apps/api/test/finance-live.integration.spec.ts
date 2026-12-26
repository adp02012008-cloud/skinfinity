import '../src/config/load-env';
import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import mongoose, { Types } from 'mongoose';
import { TransactionService } from '../src/database/transaction.service';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { FinanceService } from '../src/modules/finance/finance.service';
import { RazorpayPaymentProvider } from '../src/modules/finance/providers/razorpay-payment.provider';
import { CommissionRuleSchema } from '../src/modules/finance/schemas/commission-rule.schema';
import { FinancialAccountSchema } from '../src/modules/finance/schemas/financial-account.schema';
import { LedgerEntrySchema } from '../src/modules/finance/schemas/ledger-entry.schema';
import { LedgerTransactionSchema } from '../src/modules/finance/schemas/ledger-transaction.schema';
import { SettlementItemSchema } from '../src/modules/finance/schemas/settlement-item.schema';
import { SettlementSchema } from '../src/modules/finance/schemas/settlement.schema';
import { OrderSchema } from '../src/modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../src/modules/orders/schemas/seller-order.schema';
import { PaymentSchema } from '../src/modules/payments/schemas/payment.schema';
import { RefundSchema } from '../src/modules/payments/schemas/refund.schema';
import { WebhookEventSchema } from '../src/modules/payments/schemas/webhook-event.schema';
import type { AppEnv } from '../src/config/env.validation';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Phase 11 Live MongoDB Finance, Ledger & Webhook Integration', () => {
  const runId = Date.now().toString(36);
  const webhookSecret = `whsec_test_${runId}`;
  let conn: mongoose.Connection;
  let finance: FinanceService;

  let orderId: Types.ObjectId;
  let paymentId: Types.ObjectId;
  let sellerAId: Types.ObjectId;
  let sellerBId: Types.ObjectId;
  let soAId: Types.ObjectId;
  let soBId: Types.ObjectId;
  let adminUserId: Types.ObjectId;

  beforeAll(async () => {
    conn = await mongoose.createConnection(testUri!, {
      dbName: 'skinfinity_test',
      serverSelectionTimeoutMS: 5000,
    }).asPromise();

    const m = (name: string, schema: mongoose.Schema, collection: string): mongoose.Model<Record<string, unknown>> =>
      conn.model<Record<string, unknown>>(name, schema, collection);

    const Order = m('Order', OrderSchema, COLLECTIONS.ORDERS);
    const SellerOrder = m('SellerOrder', SellerOrderSchema, COLLECTIONS.SELLER_ORDERS);
    const Payment = m('Payment', PaymentSchema, COLLECTIONS.PAYMENTS);
    const Refund = m('Refund', RefundSchema, COLLECTIONS.REFUNDS);
    const WebhookEvent = m('WebhookEvent', WebhookEventSchema, COLLECTIONS.WEBHOOK_EVENTS);
    const CommissionRule = m('CommissionRule', CommissionRuleSchema, COLLECTIONS.COMMISSION_RULES);
    const FinancialAccount = m('FinancialAccount', FinancialAccountSchema, COLLECTIONS.FINANCIAL_ACCOUNTS);
    const LedgerTransaction = m('LedgerTransaction', LedgerTransactionSchema, COLLECTIONS.LEDGER_TRANSACTIONS);
    const LedgerEntry = m('LedgerEntry', LedgerEntrySchema, COLLECTIONS.LEDGER_ENTRIES);
    const Settlement = m('Settlement', SettlementSchema, COLLECTIONS.SETTLEMENTS);
    const SettlementItem = m('SettlementItem', SettlementItemSchema, COLLECTIONS.SETTLEMENT_ITEMS);
    const AuditLog = m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);

    const configValues: Record<string, unknown> = {
      PAYMENT_MODE: 'sandbox',
      RAZORPAY_KEY_ID: 'rzp_test_placeholder',
      RAZORPAY_KEY_SECRET: `keysec_test_${runId}`,
      RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    };
    const fakeConfig = { get: (k: string) => configValues[k] } as unknown as ConfigService<AppEnv, true>;
    const provider = new RazorpayPaymentProvider(fakeConfig);
    const txService = new TransactionService(conn);

    finance = new FinanceService(
      fakeConfig,
      txService,
      provider,
      Order as never,
      SellerOrder as never,
      Payment as never,
      Refund as never,
      WebhookEvent as never,
      CommissionRule as never,
      FinancialAccount as never,
      LedgerTransaction as never,
      LedgerEntry as never,
      Settlement as never,
      SettlementItem as never,
      AuditLog as never,
    );

    adminUserId = new Types.ObjectId();
    sellerAId = new Types.ObjectId();
    sellerBId = new Types.ObjectId();

    await CommissionRule.create({
      name: `P11 Global 10% ${runId}`,
      scope: 'GLOBAL',
      commissionType: 'PERCENTAGE',
      percentageBasisPoints: 1000,
      fixedAmountPaise: 0,
      effectiveFrom: new Date(Date.now() - 60_000),
      priority: 100,
      isActive: true,
    });

    const order = await Order.create({
      orderNumber: `P11-${runId.toUpperCase()}`,
      buyerId: new Types.ObjectId(),
      contactSnapshot: { fullName: 'Test Buyer' },
      billingAddressSnapshot: { pinCode: '560001' },
      deliveryAddressSnapshot: { pinCode: '560001' },
      itemSnapshots: [],
      currency: 'INR',
      subtotalPaise: 150000,
      discountPaise: 0,
      shippingPaise: 0,
      taxPaise: 0,
      grandTotalPaise: 150000,
      paymentStatus: 'CAPTURED',
      orderStatus: 'CONFIRMED',
    });
    orderId = order._id as Types.ObjectId;

    const [soA, soB] = await SellerOrder.create([
      {
        parentOrderId: orderId,
        sellerOrderNumber: `P11-${runId.toUpperCase()}-A`,
        sellerId: sellerAId,
        buyerId: new Types.ObjectId(),
        itemSnapshots: [],
        subtotalPaise: 100000,
        allocatedDiscountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 0,
        commissionBasisPoints: 0,
        sellerPayablePaise: 100000,
        currency: 'INR',
        orderStatus: 'DELIVERED',
      },
      {
        parentOrderId: orderId,
        sellerOrderNumber: `P11-${runId.toUpperCase()}-B`,
        sellerId: sellerBId,
        buyerId: new Types.ObjectId(),
        itemSnapshots: [],
        subtotalPaise: 50000,
        allocatedDiscountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 0,
        commissionBasisPoints: 0,
        sellerPayablePaise: 50000,
        currency: 'INR',
        orderStatus: 'DELIVERED',
      },
    ]);
    soAId = soA._id as Types.ObjectId;
    soBId = soB._id as Types.ObjectId;

    const pay = await Payment.create({
      parentOrderId: orderId,
      buyerId: new Types.ObjectId(),
      provider: 'razorpay',
      providerOrderId: `order_${runId}`,
      providerPaymentId: `pay_${runId}`,
      amountPaise: 150000,
      currency: 'INR',
      methodCategory: 'UPI',
      status: 'CAPTURED',
      idempotencyKey: `p11-pay-${runId}`,
      verified: true,
      paidAt: new Date(),
    });
    paymentId = pay._id as Types.ObjectId;
  }, 30_000);

  afterAll(async () => {
    if (conn) await conn.close();
  });

  it('posts balanced double-entry ORDER_CAPTURE ledger idempotently and reconciles seller balances', async () => {
    const tx1 = await finance.postOrderCaptureLedger(orderId.toString(), adminUserId.toString());
    const tx2 = await finance.postOrderCaptureLedger(orderId.toString(), adminUserId.toString());
    expect(tx1._id.toString()).toBe(tx2._id.toString());

    const summaryA = await finance.getSellerFinanceSummary(sellerAId.toString());
    const summaryB = await finance.getSellerFinanceSummary(sellerBId.toString());
    expect(summaryA.payableBalancePaise).toBe(90000);
    expect(summaryA.commissionPaise).toBe(10000);
    expect(summaryB.payableBalancePaise).toBe(45000);
    expect(summaryB.commissionPaise).toBe(5000);

    // Reconciliation must show zero unbalanced entries
    const recon = await finance.getReconciliationIssues();
    const unbalanced = recon.issues.filter((i) => i.type === 'UNBALANCED_LEDGER');
    expect(unbalanced).toHaveLength(0);
  }, 30_000);

  it('verifies raw-body webhook HMAC signature and ignores duplicate event IDs', async () => {
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', id: runId }), 'utf8');
    const sig = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    const first = await finance.handleRazorpayWebhook(rawBody, sig, `evt_${runId}`);
    const second = await finance.handleRazorpayWebhook(rawBody, sig, `evt_${runId}`);
    expect(first).toEqual({ received: true, duplicate: false });
    expect(second).toEqual({ received: true, duplicate: true });

    await expect(finance.handleRazorpayWebhook(rawBody, '0'.repeat(64), `evt_bad_${runId}`)).rejects.toThrow();
  }, 30_000);

  it('prevents over-refunds and posts balanced refund reversal ledger', async () => {
    await expect(
      finance.createSandboxRefund(adminUserId.toString(), {
        paymentId: paymentId.toString(),
        sellerOrderId: soBId.toString(),
        amountPaise: 200000, // exceeds captured ₹1,500
        reason: 'Over-refund test',
      }),
    ).rejects.toThrow();

    await finance.createSandboxRefund(adminUserId.toString(), {
      paymentId: paymentId.toString(),
      sellerOrderId: soBId.toString(),
      amountPaise: 50000,
      reason: 'Sandbox refund Seller B',
    });

    const summaryB = await finance.getSellerFinanceSummary(sellerBId.toString());
    expect(summaryB.payableBalancePaise).toBe(0);
  }, 30_000);

  it('prevents duplicate settlement of the same seller order', async () => {
    const periodStart = new Date(Date.now() - 3_600_000).toISOString();
    const periodEnd = new Date(Date.now() + 3_600_000).toISOString();

    const stl = await finance.createDraftSettlement(adminUserId.toString(), {
      sellerId: sellerAId.toString(),
      periodStart,
      periodEnd,
    });
    expect(stl.netPayablePaise).toBe(90000);
    expect(stl.status).toBe('ON_HOLD');

    // Second settlement for same seller & period must fail
    await expect(
      finance.createDraftSettlement(adminUserId.toString(), {
        sellerId: sellerAId.toString(),
        periodStart,
        periodEnd,
      }),
    ).rejects.toThrow();
    expect(soAId).toBeDefined();
  }, 30_000);
});
