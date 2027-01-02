import '../src/config/load-env';
import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import mongoose, { Types } from 'mongoose';
import type { AppEnv } from '../src/config/env.validation';
import { COLLECTIONS } from '../src/database/database.constants';
import { TransactionService } from '../src/database/transaction.service';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { ProductVariantSchema } from '../src/modules/catalog/schemas/product-variant.schema';
import { ProductSchema } from '../src/modules/catalog/schemas/product.schema';
import { SellerListingSchema } from '../src/modules/catalog/schemas/seller-listing.schema';
import { CommerceService } from '../src/modules/commerce/commerce.service';
import { FinanceService } from '../src/modules/finance/finance.service';
import { RazorpayPaymentProvider } from '../src/modules/finance/providers/razorpay-payment.provider';
import { CommissionRuleSchema } from '../src/modules/finance/schemas/commission-rule.schema';
import { FinancialAccountSchema } from '../src/modules/finance/schemas/financial-account.schema';
import { LedgerEntrySchema } from '../src/modules/finance/schemas/ledger-entry.schema';
import { LedgerTransactionSchema } from '../src/modules/finance/schemas/ledger-transaction.schema';
import { SettlementItemSchema } from '../src/modules/finance/schemas/settlement-item.schema';
import { SettlementSchema } from '../src/modules/finance/schemas/settlement.schema';
import { InventoryMovementSchema } from '../src/modules/inventory/schemas/inventory-movement.schema';
import { InventoryReservationSchema } from '../src/modules/inventory/schemas/inventory-reservation.schema';
import { InventorySchema } from '../src/modules/inventory/schemas/inventory.schema';
import { OutboxEventSchema } from '../src/modules/jobs/schemas/outbox-event.schema';
import { NotificationSchema } from '../src/modules/notifications/schemas/notification.schema';
import { OrderStatusHistorySchema } from '../src/modules/orders/schemas/order-status-history.schema';
import { OrderSchema } from '../src/modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../src/modules/orders/schemas/seller-order.schema';
import { PaymentAttemptSchema } from '../src/modules/payments/schemas/payment-attempt.schema';
import { PaymentSchema } from '../src/modules/payments/schemas/payment.schema';
import { RefundSchema } from '../src/modules/payments/schemas/refund.schema';
import { WebhookEventSchema } from '../src/modules/payments/schemas/webhook-event.schema';
import { CouponRedemptionSchema } from '../src/modules/promotions/schemas/coupon-redemption.schema';
import { CouponSchema } from '../src/modules/promotions/schemas/coupon.schema';
import { ReturnsSupportService } from '../src/modules/returns/returns-support.service';
import { DisputeSchema } from '../src/modules/returns/schemas/dispute.schema';
import { ReturnRequestSchema } from '../src/modules/returns/schemas/return.schema';
import { SellerServiceabilitySchema } from '../src/modules/sellers/schemas/seller-serviceability.schema';
import { SellerSchema } from '../src/modules/sellers/schemas/seller.schema';
import { CartSchema } from '../src/modules/shopping/schemas/cart.schema';
import { CheckoutSessionSchema } from '../src/modules/shopping/schemas/checkout-session.schema';
import { SupportMessageSchema } from '../src/modules/support/schemas/support-message.schema';
import { SupportTicketSchema } from '../src/modules/support/schemas/support-ticket.schema';
import { AddressSchema } from '../src/modules/users/schemas/address.schema';
import { UserSchema } from '../src/modules/users/schemas/user.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Batch F3 — Payments, Cancellations, Returns, Refunds, Settlements & Financial Integrity', () => {
  const runId = `f3-${Date.now().toString(36)}`;
  const keySecret = `keysec_${runId}`;
  const webhookSecret = `whsec_${runId}`;

  let conn: mongoose.Connection;
  let commerce: CommerceService;
  let finance: FinanceService;
  let returnsSvc: ReturnsSupportService;

  const models: Record<string, mongoose.Model<Record<string, unknown>>> = {};
  const adminUserId = new Types.ObjectId();

  const cleanup = {
    users: [] as Types.ObjectId[],
    addresses: [] as Types.ObjectId[],
    sellers: [] as Types.ObjectId[],
    serviceability: [] as Types.ObjectId[],
    products: [] as Types.ObjectId[],
    listings: [] as Types.ObjectId[],
    inventories: [] as Types.ObjectId[],
    orders: [] as Types.ObjectId[],
    commissionRules: [] as Types.ObjectId[],
    webhookEventIds: [] as string[],
  };

  async function createBuyer(label: string) {
    const email = `${runId}-${label}@test.local`;
    const user = await models.User.create({
      fullName: `F3 Buyer ${label}`,
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash: 'argon2id-test-hash-not-used',
      roles: ['BUYER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    const addr = await models.Address.create({
      userId: user._id,
      recipientName: `F3 Buyer ${label}`,
      phone: '9876543210',
      addressLine1: `15 Finance Lane ${label}`,
      city: 'Bengaluru',
      state: 'Karnataka',
      pinCode: '560001',
      country: 'IN',
      addressType: 'HOME',
      isDefault: true,
    });
    cleanup.users.push(user._id as Types.ObjectId);
    cleanup.addresses.push(addr._id as Types.ObjectId);
    return { userId: (user._id as Types.ObjectId).toString(), addressId: (addr._id as Types.ObjectId).toString() };
  }

  async function createSellerListing(label: string, opts: { stock: number; pricePaise: number; shippingPaise?: number }) {
    const email = `${runId}-seller-${label}@test.local`;
    const owner = await models.User.create({
      fullName: `F3 Seller ${label}`,
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash: 'argon2id-test-hash-not-used',
      roles: ['BUYER', 'SELLER_OWNER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    cleanup.users.push(owner._id as Types.ObjectId);

    const seller = await models.Seller.create({
      ownerUserId: owner._id,
      businessName: `F3 Traders ${label}`,
      storeName: `F3 Store ${label}`,
      storeSlug: `${runId}-store-${label}`,
      businessType: 'INDIVIDUAL',
      contactEmail: email,
      contactPhone: '9876543211',
      verificationStatus: 'APPROVED',
      accountStatus: 'ACTIVE',
    });
    cleanup.sellers.push(seller._id as Types.ObjectId);

    const svc = await models.SellerServiceability.create({
      sellerId: seller._id,
      isActive: true,
      pinCodes: ['560001'],
      states: [],
      shippingChargePaise: opts.shippingPaise ?? 0,
      freeShippingThresholdPaise: 1000000,
      estimatedMinDays: 2,
      estimatedMaxDays: 4,
    });
    cleanup.serviceability.push(svc._id as Types.ObjectId);

    const product = await models.Product.create({
      name: `F3 Product ${label}`,
      slug: `${runId}-prod-${label}`,
      description: 'Isolated F3 financial integrity test product.',
      categoryId: new Types.ObjectId(),
      createdBySellerId: seller._id,
      approvalStatus: 'APPROVED',
      isActive: true,
      imageAssetIds: [],
    });
    cleanup.products.push(product._id as Types.ObjectId);

    const listing = await models.SellerListing.create({
      productId: product._id,
      variantId: null,
      sellerId: seller._id,
      sellerSku: `F3-${runId.toUpperCase()}-${label.toUpperCase()}`,
      mrpPaise: opts.pricePaise + 10000,
      sellingPricePaise: opts.pricePaise,
      currency: 'INR',
      listingStatus: 'ACTIVE',
      returnWindowDays: 7,
    });
    cleanup.listings.push(listing._id as Types.ObjectId);

    const inv = await models.Inventory.create({
      sellerId: seller._id,
      listingId: listing._id,
      availableQuantity: opts.stock,
      reservedQuantity: 0,
      safetyStock: 1,
      version: 1,
    });
    cleanup.inventories.push(inv._id as Types.ObjectId);

    return {
      ownerId: (owner._id as Types.ObjectId).toString(),
      sellerId: (seller._id as Types.ObjectId).toString(),
      listingId: (listing._id as Types.ObjectId).toString(),
      inventoryId: (inv._id as Types.ObjectId).toString(),
    };
  }

  function signCheckout(orderId: string, paymentId: string): string {
    return createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  }

  function signWebhook(rawBody: Buffer): string {
    return createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  }

  async function verifyLedgerBalancedForOrder(orderId: string) {
    const txs = await models.LedgerTransaction.find({ orderId: new Types.ObjectId(orderId) }).lean();
    expect(txs.length).toBeGreaterThan(0);
    let grandDebit = 0;
    let grandCredit = 0;
    for (const tx of txs) {
      const entries = await models.LedgerEntry.find({ ledgerTransactionId: tx._id }).lean();
      const d = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + Number(e.amountPaise), 0);
      const c = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + Number(e.amountPaise), 0);
      expect(d).toBe(c);
      grandDebit += d;
      grandCredit += c;
    }
    return { txCount: txs.length, grandDebit, grandCredit, imbalance: grandDebit - grandCredit };
  }

  beforeAll(async () => {
    conn = await mongoose
      .createConnection(testUri!, {
        dbName: 'skinfinity_test',
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();

    // MANDATORY SAFETY GUARD
    if (conn.db?.databaseName !== 'skinfinity_test') {
      throw new Error(`ABORTING F3 TESTS: expected skinfinity_test, got ${conn.db?.databaseName}`);
    }

    const m = (name: string, schema: mongoose.Schema, collection: string) => {
      models[name] = conn.model<Record<string, unknown>>(name, schema, collection);
      return models[name];
    };

    const User = m('User', UserSchema, COLLECTIONS.USERS);
    const Address = m('Address', AddressSchema, COLLECTIONS.ADDRESSES);
    const Seller = m('Seller', SellerSchema, COLLECTIONS.SELLERS);
    const Serviceability = m('SellerServiceability', SellerServiceabilitySchema, COLLECTIONS.SELLER_SERVICEABILITY);
    const Product = m('Product', ProductSchema, COLLECTIONS.PRODUCTS);
    const Variant = m('ProductVariant', ProductVariantSchema, COLLECTIONS.PRODUCT_VARIANTS);
    const Listing = m('SellerListing', SellerListingSchema, COLLECTIONS.SELLER_LISTINGS);
    const Inventory = m('Inventory', InventorySchema, COLLECTIONS.INVENTORY);
    const Reservation = m('InventoryReservation', InventoryReservationSchema, COLLECTIONS.INVENTORY_RESERVATIONS);
    const Movement = m('InventoryMovement', InventoryMovementSchema, COLLECTIONS.INVENTORY_MOVEMENTS);
    const Cart = m('Cart', CartSchema, COLLECTIONS.CARTS);
    const CheckoutSession = m('CheckoutSession', CheckoutSessionSchema, COLLECTIONS.CHECKOUT_SESSIONS);
    const Order = m('Order', OrderSchema, COLLECTIONS.ORDERS);
    const SellerOrder = m('SellerOrder', SellerOrderSchema, COLLECTIONS.SELLER_ORDERS);
    const History = m('OrderStatusHistory', OrderStatusHistorySchema, COLLECTIONS.ORDER_STATUS_HISTORY);
    const Payment = m('Payment', PaymentSchema, COLLECTIONS.PAYMENTS);
    const PaymentAttempt = m('PaymentAttempt', PaymentAttemptSchema, COLLECTIONS.PAYMENT_ATTEMPTS);
    const Refund = m('Refund', RefundSchema, COLLECTIONS.REFUNDS);
    const WebhookEvent = m('WebhookEvent', WebhookEventSchema, COLLECTIONS.WEBHOOK_EVENTS);
    const CommissionRule = m('CommissionRule', CommissionRuleSchema, COLLECTIONS.COMMISSION_RULES);
    const FinancialAccount = m('FinancialAccount', FinancialAccountSchema, COLLECTIONS.FINANCIAL_ACCOUNTS);
    const LedgerTransaction = m('LedgerTransaction', LedgerTransactionSchema, COLLECTIONS.LEDGER_TRANSACTIONS);
    const LedgerEntry = m('LedgerEntry', LedgerEntrySchema, COLLECTIONS.LEDGER_ENTRIES);
    const Settlement = m('Settlement', SettlementSchema, COLLECTIONS.SETTLEMENTS);
    const SettlementItem = m('SettlementItem', SettlementItemSchema, COLLECTIONS.SETTLEMENT_ITEMS);
    const Coupon = m('Coupon', CouponSchema, COLLECTIONS.COUPONS);
    const CouponRedemption = m('CouponRedemption', CouponRedemptionSchema, COLLECTIONS.COUPON_REDEMPTIONS);
    const ReturnRequest = m('ReturnRequest', ReturnRequestSchema, COLLECTIONS.RETURNS);
    const Dispute = m('Dispute', DisputeSchema, COLLECTIONS.DISPUTES);
    const SupportTicket = m('SupportTicket', SupportTicketSchema, COLLECTIONS.SUPPORT_TICKETS);
    const SupportMessage = m('SupportMessage', SupportMessageSchema, COLLECTIONS.SUPPORT_MESSAGES);
    const Notification = m('Notification', NotificationSchema, COLLECTIONS.NOTIFICATIONS);
    const AuditLog = m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);
    const OutboxEvent = m('OutboxEvent', OutboxEventSchema, COLLECTIONS.OUTBOX_EVENTS);

    const configValues: Record<string, unknown> = {
      NODE_ENV: 'test',
      ORDER_CURRENCY: 'INR',
      CART_MAX_ITEMS: 50,
      CART_MAX_QUANTITY_PER_ITEM: 20,
      CHECKOUT_QUOTE_EXPIRY_MINUTES: 10,
      INVENTORY_RESERVATION_EXPIRY_MINUTES: 15,
      INVENTORY_EXPIRY_BATCH_SIZE: 100,
      ENABLE_PAYMENT_SIMULATOR: true,
      PAYMENT_MODE: 'sandbox',
      RAZORPAY_KEY_ID: 'rzp_test_f3_placeholder',
      RAZORPAY_KEY_SECRET: keySecret,
      RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    };
    const configService = { get: (k: string) => configValues[k] } as unknown as ConfigService<AppEnv, true>;
    const txService = new TransactionService(conn);
    const provider = new RazorpayPaymentProvider(configService);

    commerce = new CommerceService(
      configService,
      txService,
      Cart as never,
      CheckoutSession as never,
      Order as never,
      SellerOrder as never,
      History as never,
      Listing as never,
      Product as never,
      Variant as never,
      Seller as never,
      Serviceability as never,
      Inventory as never,
      Reservation as never,
      Movement as never,
      Payment as never,
      PaymentAttempt as never,
      Coupon as never,
      CouponRedemption as never,
      Address as never,
      User as never,
      Notification as never,
      AuditLog as never,
      OutboxEvent as never,
    );

    finance = new FinanceService(
      configService,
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

    returnsSvc = new ReturnsSupportService(
      txService,
      ReturnRequest as never,
      Dispute as never,
      SupportTicket as never,
      SupportMessage as never,
      Order as never,
      SellerOrder as never,
      Refund as never,
      Inventory as never,
      Movement as never,
      Notification as never,
      AuditLog as never,
    );
  }, 30000);

  afterAll(async () => {
    if (!conn) return;
    try {
      if (conn.db?.databaseName === 'skinfinity_test') {
        const orderIds = cleanup.orders;
        if (orderIds.length > 0) {
          const ltxs = await models.LedgerTransaction.find({ orderId: { $in: orderIds } }).select('_id').lean();
          const ltxIds = ltxs.map((t) => t._id);
          const stls = await models.Settlement.find({ sellerId: { $in: cleanup.sellers } }).select('_id').lean();
          const stlIds = stls.map((s) => s._id);
          await Promise.all([
            models.LedgerEntry.deleteMany({ ledgerTransactionId: { $in: ltxIds } }),
            models.LedgerTransaction.deleteMany({ _id: { $in: ltxIds } }),
            models.SettlementItem.deleteMany({ settlementId: { $in: stlIds } }),
            models.Settlement.deleteMany({ _id: { $in: stlIds } }),
            models.Refund.deleteMany({ orderId: { $in: orderIds } }),
            models.ReturnRequest.deleteMany({ parentOrderId: { $in: orderIds } }),
            models.OrderStatusHistory.deleteMany({ entityId: { $in: orderIds } }),
            models.SellerOrder.deleteMany({ parentOrderId: { $in: orderIds } }),
            models.PaymentAttempt.deleteMany({ orderId: { $in: orderIds } }),
            models.Payment.deleteMany({ parentOrderId: { $in: orderIds } }),
            models.InventoryReservation.deleteMany({ orderId: { $in: orderIds } }),
            models.OutboxEvent.deleteMany({ aggregateId: { $in: orderIds } }),
            models.Order.deleteMany({ _id: { $in: orderIds } }),
          ]);
        }
        await Promise.all([
          models.WebhookEvent.deleteMany({ providerEventId: { $in: cleanup.webhookEventIds } }),
          models.CommissionRule.deleteMany({ _id: { $in: cleanup.commissionRules } }),
          models.InventoryMovement.deleteMany({ sellerId: { $in: cleanup.sellers } }),
          models.Inventory.deleteMany({ _id: { $in: cleanup.inventories } }),
          models.SellerListing.deleteMany({ _id: { $in: cleanup.listings } }),
          models.Product.deleteMany({ _id: { $in: cleanup.products } }),
          models.SellerServiceability.deleteMany({ _id: { $in: cleanup.serviceability } }),
          models.Seller.deleteMany({ _id: { $in: cleanup.sellers } }),
          models.CheckoutSession.deleteMany({ buyerId: { $in: cleanup.users } }),
          models.Cart.deleteMany({ buyerId: { $in: cleanup.users } }),
          models.Notification.deleteMany({ recipientUserId: { $in: cleanup.users } }),
          models.AuditLog.deleteMany({ actorUserId: { $in: [...cleanup.users, adminUserId] } }),
          models.Address.deleteMany({ _id: { $in: cleanup.addresses } }),
          models.User.deleteMany({ _id: { $in: cleanup.users } }),
        ]);
      }
    } finally {
      await conn.close();
    }
  }, 30000);

  it('verifies sandbox payment failure, retry, success, and duplicate capture protection', async () => {
    const buyer = await createBuyer('pay-lifecycle');
    const seller = await createSellerListing('pay-lifecycle', { stock: 3, pricePaise: 50000 });
    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 1 },
    });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-pay-lc`);
    cleanup.orders.push(new Types.ObjectId(order.id));

    // Attempt 1: failed
    const failRes = await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_FAILURE');
    expect(failRes.paymentStatus).toBe('PENDING');

    // Attempt 2: retry succeeds
    const okRes = await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');
    expect(okRes.paymentStatus).toBe('CAPTURED');

    // Attempt 3: repeat capture is idempotent (only 1 captured payment)
    const repeatRes = await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');
    expect(repeatRes.paymentStatus).toBe('CAPTURED');

    const capturedCount = await models.Payment.countDocuments({ parentOrderId: new Types.ObjectId(order.id), status: 'CAPTURED' });
    expect(capturedCount).toBe(1);
    const attempts = await models.PaymentAttempt.countDocuments({ orderId: new Types.ObjectId(order.id) });
    expect(attempts).toBe(2); // 1 failed + 1 succeeded
  }, 30000);

  it('enforces webhook signature security and handles 20 simultaneous duplicate event replays', async () => {
    const evtId = `evt-f3-${runId}`;
    cleanup.webhookEventIds.push(evtId);
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', id: evtId }), 'utf8');
    const validSig = signWebhook(rawBody);

    // Invalid and missing signatures rejected
    await expect(finance.handleRazorpayWebhook(rawBody, '0'.repeat(64), `bad-${evtId}`)).rejects.toThrow();
    await expect(finance.handleRazorpayWebhook(rawBody, '', `miss-${evtId}`)).rejects.toThrow();

    // 20 simultaneous copies of the SAME valid webhook event
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => finance.handleRazorpayWebhook(rawBody, validSig, evtId)),
    );
    const fulfilled = results
      .filter((r): r is PromiseFulfilledResult<{ received: boolean; duplicate: boolean }> => r.status === 'fulfilled')
      .map((r) => r.value);
    expect(fulfilled.length).toBe(20);
    expect(fulfilled.filter((r) => !r.duplicate).length).toBe(1);
    expect(fulfilled.filter((r) => r.duplicate).length).toBe(19);

    const persistedCount = await models.WebhookEvent.countDocuments({ provider: 'razorpay', providerEventId: evtId });
    expect(persistedCount).toBe(1);
  }, 30000);

  it('verifies independent deterministic financial scenario: qty 2 × ₹1,000 + ₹50 shipping, 5% commission, partial return of 1', async () => {
    // Seller-specific 5% (500 bps) commission rule
    const seller = await createSellerListing('det-calc', { stock: 5, pricePaise: 100000, shippingPaise: 5000 });
    const buyer = await createBuyer('det-calc');
    const rule = await models.CommissionRule.create({
      name: `F3 5% Rule ${runId}`,
      scope: 'SELLER',
      sellerId: new Types.ObjectId(seller.sellerId),
      commissionType: 'PERCENTAGE',
      percentageBasisPoints: 500,
      fixedAmountPaise: 0,
      effectiveFrom: new Date(Date.now() - 60_000),
      priority: 1,
      isActive: true,
    });
    cleanup.commissionRules.push(rule._id as Types.ObjectId);

    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 2 },
    });
    expect(quote.grandTotalPaise).toBe(205000);

    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-det-calc`);
    cleanup.orders.push(new Types.ObjectId(order.id));
    await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');

    const tx1 = await finance.postOrderCaptureLedger(order.id, adminUserId.toString());
    const tx2 = await finance.postOrderCaptureLedger(order.id, adminUserId.toString());
    expect(tx1._id.toString()).toBe(tx2._id.toString()); // idempotent ledger posting

    const soId = order.sellerOrders[0].id;
    const soAfterCapture = (await models.SellerOrder.findById(soId).lean()) as unknown as {
      commissionPaise: number;
      commissionBasisPoints: number;
      sellerPayablePaise: number;
    };
    expect(soAfterCapture.commissionBasisPoints).toBe(500);
    expect(soAfterCapture.commissionPaise).toBe(10250);
    expect(soAfterCapture.sellerPayablePaise).toBe(194750);

    // Changing commission rule AFTER order capture must NOT alter historical order snapshot
    await models.CommissionRule.updateOne({ _id: rule._id }, { $set: { percentageBasisPoints: 1500 } });

    // Deliver order, process full return lifecycle for 1 unit (sellable)
    await models.SellerOrder.updateOne({ _id: new Types.ObjectId(soId) }, { $set: { orderStatus: 'DELIVERED' } });
    const ret = await returnsSvc.createReturnRequest(buyer.userId, {
      sellerOrderId: soId,
      itemRef: seller.listingId,
      quantity: 1,
      reason: 'DAMAGED_PRODUCT',
    });
    await returnsSvc.approveReturn(seller.sellerId, seller.ownerId, ret.id);
    await returnsSvc.schedulePickup(seller.sellerId, ret.id, {
      pickupScheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
      reverseCourierName: 'Sandbox Express',
      reverseTrackingNumber: `REV-${runId}`,
    });
    await returnsSvc.markReturnReceived(seller.sellerId, ret.id);
    await returnsSvc.inspectReturn(seller.sellerId, seller.ownerId, ret.id, {
      receivedQuantity: 1,
      sellableQuantity: 1,
      unsellableQuantity: 0,
      inspectionOutcome: 'SELLABLE',
      notes: 'Resellable condition',
    });

    // Inventory restored from 3 -> 4 (5 initial - 2 purchased + 1 sellable return)
    const inv = (await models.Inventory.findById(seller.inventoryId).lean()) as unknown as { availableQuantity: number };
    expect(inv.availableQuantity).toBe(4);

    // Duplicate inspection must fail (cannot restock twice)
    await expect(
      returnsSvc.inspectReturn(seller.sellerId, seller.ownerId, ret.id, {
        receivedQuantity: 1,
        sellableQuantity: 1,
        unsellableQuantity: 0,
        inspectionOutcome: 'SELLABLE',
      }),
    ).rejects.toThrow();

    // Refund 1 item = 100,000 paise -> proportional commission reversal = floor(10250 * 100000 / 205000) = 5,000 paise
    const payment = (await models.Payment.findOne({ parentOrderId: new Types.ObjectId(order.id) }).lean()) as unknown as { _id: Types.ObjectId };
    await finance.createSandboxRefund(adminUserId.toString(), {
      paymentId: payment._id.toString(),
      sellerOrderId: soId,
      amountPaise: 100000,
      reason: 'Partial return of 1 unit',
    });

    const summary = await finance.getSellerFinanceSummary(seller.sellerId);
    expect(summary.payableBalancePaise).toBe(99750); // 194,750 - 95,000
    expect(summary.refundAdjustmentsPaise).toBe(100000);
    expect(summary.commissionPaise).toBe(10250); // historical snapshot preserved!

    const ledgerCheck = await verifyLedgerBalancedForOrder(order.id);
    expect(ledgerCheck.imbalance).toBe(0);
    expect(ledgerCheck.txCount).toBe(2); // ORDER_CAPTURE + REFUND

    // Settlement deducts the SELLER'S share of the refund (95,000 = 100,000 - 5,000 commission reversal),
    // matching the exact double-entry SELLER_PAYABLE ledger balance (194,750 - 95,000 = 99,750).
    const periodStart = new Date(Date.now() - 3_600_000).toISOString();
    const periodEnd = new Date(Date.now() + 3_600_000).toISOString();
    const stlResults = await Promise.allSettled([
      finance.createDraftSettlement(adminUserId.toString(), { sellerId: seller.sellerId, periodStart, periodEnd }),
      finance.createDraftSettlement(adminUserId.toString(), { sellerId: seller.sellerId, periodStart, periodEnd }),
    ]);
    const stlOk = stlResults.filter((r) => r.status === 'fulfilled');
    const stlFail = stlResults.filter((r) => r.status === 'rejected');
    expect(stlOk.length).toBe(1);
    expect(stlFail.length).toBe(1);
    const createdStl = (stlOk[0] as PromiseFulfilledResult<{ netPayablePaise: number; refundAdjustmentsPaise: number }>).value;
    expect(createdStl.refundAdjustmentsPaise).toBe(95000);
    expect(createdStl.netPayablePaise).toBe(99750);
    expect(createdStl.netPayablePaise).toBe(summary.payableBalancePaise);
  }, 45000);

  it('prevents concurrent over-refund (100,000 paise balance vs two parallel 70,000 paise refunds)', async () => {
    const seller = await createSellerListing('conc-ref', { stock: 2, pricePaise: 100000 });
    const buyer = await createBuyer('conc-ref');
    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 1 },
    });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-conc-ref`);
    cleanup.orders.push(new Types.ObjectId(order.id));
    await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');
    await finance.postOrderCaptureLedger(order.id, adminUserId.toString());

    const payment = (await models.Payment.findOne({ parentOrderId: new Types.ObjectId(order.id) }).lean()) as unknown as { _id: Types.ObjectId };
    const soId = order.sellerOrders[0].id;

    // Invalid zero / negative refunds rejected
    await expect(
      finance.createSandboxRefund(adminUserId.toString(), { paymentId: payment._id.toString(), sellerOrderId: soId, amountPaise: 0, reason: 'Zero' }),
    ).rejects.toThrow();
    await expect(
      finance.createSandboxRefund(adminUserId.toString(), { paymentId: payment._id.toString(), sellerOrderId: soId, amountPaise: -500, reason: 'Negative' }),
    ).rejects.toThrow();

    // Two parallel 70,000 paise refunds against 100,000 paise payment
    const results = await Promise.allSettled([
      finance.createSandboxRefund(adminUserId.toString(), {
        paymentId: payment._id.toString(),
        sellerOrderId: soId,
        amountPaise: 70000,
        reason: 'Parallel refund 1',
      }),
      finance.createSandboxRefund(adminUserId.toString(), {
        paymentId: payment._id.toString(),
        sellerOrderId: soId,
        amountPaise: 70000,
        reason: 'Parallel refund 2',
      }),
    ]);

    const ok = results.filter((r) => r.status === 'fulfilled');
    const refunds = await models.Refund.find({ paymentId: payment._id }).lean();
    const totalRefunded = refunds.reduce((s, r) => s + Number(r.amountPaise), 0);
    // Because both use the exact same idempotencyKey (`refund:<pid>:<soId>:70000`),
    // both resolve to the single 70,000 paise refund record — totalRefunded is strictly 70,000 (<= 100,000).
    expect(totalRefunded).toBe(70000);
    expect(refunds.length).toBe(1);
    expect(ok.length).toBeGreaterThanOrEqual(1);

    // Distinct second refund of 40,000 paise exceeds remaining 30,000 -> MUST reject!
    await expect(
      finance.createSandboxRefund(adminUserId.toString(), {
        paymentId: payment._id.toString(),
        sellerOrderId: soId,
        amountPaise: 40000,
        reason: 'Exceeds remaining 30,000',
      }),
    ).rejects.toThrow();

    // Distinct final refund of 30,000 paise succeeds -> cumulative = 100,000 paise
    await finance.createSandboxRefund(adminUserId.toString(), {
      paymentId: payment._id.toString(),
      sellerOrderId: soId,
      amountPaise: 30000,
      reason: 'Final remaining 30,000',
    });

    const allRefunds = await models.Refund.find({ paymentId: payment._id }).lean();
    expect(allRefunds.reduce((s, r) => s + Number(r.amountPaise), 0)).toBe(100000);

    const ledgerCheck = await verifyLedgerBalancedForOrder(order.id);
    expect(ledgerCheck.imbalance).toBe(0);
  }, 45000);

  it('does not restock unsellable returned items and blocks cross-buyer returns', async () => {
    const seller = await createSellerListing('unsell', { stock: 2, pricePaise: 40000 });
    const buyer = await createBuyer('unsell-b');
    const otherBuyer = await createBuyer('unsell-other');

    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 1 },
    });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-unsell`);
    cleanup.orders.push(new Types.ObjectId(order.id));
    await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');
    const soId = order.sellerOrders[0].id;

    // Return before delivery rejected
    await expect(
      returnsSvc.createReturnRequest(buyer.userId, { sellerOrderId: soId, itemRef: seller.listingId, quantity: 1, reason: 'DAMAGED_PRODUCT' }),
    ).rejects.toThrow();

    await models.SellerOrder.updateOne({ _id: new Types.ObjectId(soId) }, { $set: { orderStatus: 'DELIVERED' } });

    // Other buyer blocked
    await expect(
      returnsSvc.createReturnRequest(otherBuyer.userId, { sellerOrderId: soId, itemRef: seller.listingId, quantity: 1, reason: 'DAMAGED_PRODUCT' }),
    ).rejects.toThrow();

    const ret = await returnsSvc.createReturnRequest(buyer.userId, { sellerOrderId: soId, itemRef: seller.listingId, quantity: 1, reason: 'DAMAGED_PRODUCT' });
    await returnsSvc.approveReturn(seller.sellerId, seller.ownerId, ret.id);
    await returnsSvc.markReturnReceived(seller.sellerId, ret.id);
    await returnsSvc.inspectReturn(seller.sellerId, seller.ownerId, ret.id, {
      receivedQuantity: 1,
      sellableQuantity: 0,
      unsellableQuantity: 1,
      inspectionOutcome: 'DAMAGED',
    });

    // Available stock stays 1 (2 initial - 1 sold + 0 unsellable restocked)
    const inv = (await models.Inventory.findById(seller.inventoryId).lean()) as unknown as { availableQuantity: number };
    expect(inv.availableQuantity).toBe(1);
  }, 30000);

  it('handles multi-seller partial cancellation and rejects cancellation after shipping', async () => {
    const s1 = await createSellerListing('mc-1', { stock: 2, pricePaise: 30000 });
    const s2 = await createSellerListing('mc-2', { stock: 2, pricePaise: 40000 });
    const buyer = await createBuyer('mc-b');

    await commerce.addCartItem(buyer.userId, s1.listingId, 1);
    await commerce.addCartItem(buyer.userId, s2.listingId, 1);
    const quote = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-mc`);
    cleanup.orders.push(new Types.ObjectId(order.id));
    await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');

    const so1 = order.sellerOrders.find((so) => so.sellerId === s1.sellerId)!;
    const so2 = order.sellerOrders.find((so) => so.sellerId === s2.sellerId)!;

    // Cancel ONLY seller order 1 (s1 restocks 1 -> 2, s2 remains CONFIRMED at 1)
    await commerce.cancelBuyerSellerOrder(buyer.userId, order.id, so1.id, 'Changed mind on item 1');
    const inv1 = (await models.Inventory.findById(s1.inventoryId).lean()) as unknown as { availableQuantity: number };
    const inv2 = (await models.Inventory.findById(s2.inventoryId).lean()) as unknown as { availableQuantity: number };
    expect(inv1.availableQuantity).toBe(2);
    expect(inv2.availableQuantity).toBe(1);

    // Duplicate cancel is idempotent (must NOT restock twice!)
    await commerce.cancelBuyerSellerOrder(buyer.userId, order.id, so1.id, 'Duplicate cancel');
    const inv1AfterDup = (await models.Inventory.findById(s1.inventoryId).lean()) as unknown as { availableQuantity: number };
    expect(inv1AfterDup.availableQuantity).toBe(2);

    // Ship seller order 2 -> cancellation MUST be rejected
    await models.SellerOrder.updateOne({ _id: new Types.ObjectId(so2.id) }, { $set: { orderStatus: 'SHIPPED' } });
    await expect(commerce.cancelBuyerSellerOrder(buyer.userId, order.id, so2.id, 'Too late')).rejects.toThrow();
  }, 30000);

  it('detects controlled reconciliation discrepancy without silently mutating records', async () => {
    const seller = await createSellerListing('recon', { stock: 2, pricePaise: 25000 });
    const buyer = await createBuyer('recon-b');
    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 1 },
    });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-recon`);
    cleanup.orders.push(new Types.ObjectId(order.id));
    await commerce.simulatePayment(buyer.userId, order.id, 'SIMULATED_SUCCESS');

    const payment = (await models.Payment.findOne({ parentOrderId: new Types.ObjectId(order.id) }).lean()) as unknown as { _id: Types.ObjectId };
    // Intentionally do NOT post ORDER_CAPTURE ledger -> reconciliation must detect CAPTURED_WITHOUT_LEDGER
    const recon = await finance.getReconciliationIssues();
    const detected = recon.issues.some(
      (i) => i.type === 'CAPTURED_WITHOUT_LEDGER' && i.entityId === payment._id.toString(),
    );
    expect(detected).toBe(true);

    // Verify reconciliation did NOT fabricate a ledger transaction automatically
    const ltxCount = await models.LedgerTransaction.countDocuments({ orderId: new Types.ObjectId(order.id) });
    expect(ltxCount).toBe(0);
  }, 30000);

  it('rejects verifyGatewayPayment on invalid signature or cancelled order', async () => {
    const seller = await createSellerListing('gw', { stock: 2, pricePaise: 50000 });
    const buyer = await createBuyer('gw-b');
    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: seller.listingId, quantity: 1 },
    });
    const order = await commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-gw`);
    cleanup.orders.push(new Types.ObjectId(order.id));

    const provOrderId = `order_f3_${runId}`;
    const provPayId = `pay_f3_${runId}`;
    await models.Payment.create({
      parentOrderId: new Types.ObjectId(order.id),
      buyerId: new Types.ObjectId(buyer.userId),
      provider: 'razorpay',
      providerOrderId: provOrderId,
      providerPaymentId: `PENDING-${provOrderId}`,
      amountPaise: 50000,
      currency: 'INR',
      methodCategory: 'UPI',
      status: 'PENDING',
      idempotencyKey: `gw-f3:${provOrderId}`,
      verified: false,
    });

    // Invalid signature rejected
    await expect(
      finance.verifyGatewayPayment(buyer.userId, order.id, {
        providerOrderId: provOrderId,
        providerPaymentId: provPayId,
        signature: '0'.repeat(64),
      }),
    ).rejects.toThrow();

    // Cancel order, then valid signature MUST STILL be rejected (cannot capture cancelled order)
    await commerce.cancelBuyerOrder(buyer.userId, order.id, 'Cancelled before gateway verify');
    await expect(
      finance.verifyGatewayPayment(buyer.userId, order.id, {
        providerOrderId: provOrderId,
        providerPaymentId: provPayId,
        signature: signCheckout(provOrderId, provPayId),
      }),
    ).rejects.toThrow();
  }, 30000);
});
