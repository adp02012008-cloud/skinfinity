import '../src/config/load-env';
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
import { CouponRedemptionSchema } from '../src/modules/promotions/schemas/coupon-redemption.schema';
import { CouponSchema } from '../src/modules/promotions/schemas/coupon.schema';
import { SellerPortalService } from '../src/modules/sellers/seller-portal.service';
import { SellerServiceabilitySchema } from '../src/modules/sellers/schemas/seller-serviceability.schema';
import { SellerSchema } from '../src/modules/sellers/schemas/seller.schema';
import { CartSchema } from '../src/modules/shopping/schemas/cart.schema';
import { CheckoutSessionSchema } from '../src/modules/shopping/schemas/checkout-session.schema';
import { AddressSchema } from '../src/modules/users/schemas/address.schema';
import { UserSchema } from '../src/modules/users/schemas/user.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

interface RaceStats {
  scenario: string;
  initialStock: number;
  parallelBuyers: number;
  accepted: number;
  rejected: number;
  finalAvailable: number;
  finalReserved: number;
  oversold: number;
}

describeLive('Batch F2 — Orders, Inventory Concurrency, Checkout Integrity & Reservation Recovery', () => {
  const runId = `f2-${Date.now().toString(36)}`;
  let conn: mongoose.Connection;
  let commerce: CommerceService;
  let sellerPortal: SellerPortalService;

  const models: Record<string, mongoose.Model<Record<string, unknown>>> = {};
  const createdIds = {
    users: [] as Types.ObjectId[],
    addresses: [] as Types.ObjectId[],
    sellers: [] as Types.ObjectId[],
    serviceability: [] as Types.ObjectId[],
    products: [] as Types.ObjectId[],
    variants: [] as Types.ObjectId[],
    listings: [] as Types.ObjectId[],
    inventories: [] as Types.ObjectId[],
  };
  const raceReport: RaceStats[] = [];

  async function createBuyer(label: string, pinCode = '560001') {
    const email = `${runId}-${label}@test.local`;
    const user = await models.User.create({
      fullName: `F2 Buyer ${label}`,
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash: 'argon2id-test-hash-not-used',
      roles: ['BUYER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    const addr = await models.Address.create({
      userId: user._id,
      recipientName: `F2 Buyer ${label}`,
      phone: '9876543210',
      addressLine1: `10 Test Lane ${label}`,
      city: 'Bengaluru',
      state: 'Karnataka',
      pinCode,
      country: 'IN',
      addressType: 'HOME',
      isDefault: true,
    });
    createdIds.users.push(user._id as Types.ObjectId);
    createdIds.addresses.push(addr._id as Types.ObjectId);
    return { userId: (user._id as Types.ObjectId).toString(), addressId: (addr._id as Types.ObjectId).toString() };
  }

  async function createSellerAndListing(
    label: string,
    opts: {
      stock: number;
      reserved?: number;
      pricePaise?: number;
      mrpPaise?: number;
      pinCodes?: string[];
      shippingChargePaise?: number;
      sellerStatus?: string;
      listingStatus?: string;
      withVariant?: boolean;
      variantActive?: boolean;
      productId?: Types.ObjectId;
    },
  ) {
    const ownerEmail = `${runId}-seller-${label}@test.local`;
    const owner = await models.User.create({
      fullName: `F2 Seller Owner ${label}`,
      email: ownerEmail,
      normalizedEmail: ownerEmail.toLowerCase(),
      passwordHash: 'argon2id-test-hash-not-used',
      roles: ['BUYER', 'SELLER_OWNER'],
      accountStatus: 'ACTIVE',
      emailVerified: true,
    });
    createdIds.users.push(owner._id as Types.ObjectId);

    const seller = await models.Seller.create({
      ownerUserId: owner._id,
      businessName: `F2 Traders ${label}`,
      storeName: `F2 Store ${label}`,
      storeSlug: `${runId}-store-${label}`,
      businessType: 'INDIVIDUAL',
      contactEmail: `${runId}-seller-${label}@test.local`,
      contactPhone: '9876543211',
      verificationStatus: 'APPROVED',
      accountStatus: opts.sellerStatus ?? 'ACTIVE',
    });
    createdIds.sellers.push(seller._id as Types.ObjectId);

    const svc = await models.SellerServiceability.create({
      sellerId: seller._id,
      isActive: true,
      pinCodes: opts.pinCodes ?? ['560001', '560002'],
      states: [],
      shippingChargePaise: opts.shippingChargePaise ?? 4900,
      freeShippingThresholdPaise: 500000,
      estimatedMinDays: 2,
      estimatedMaxDays: 4,
    });
    createdIds.serviceability.push(svc._id as Types.ObjectId);

    let productId = opts.productId;
    if (!productId) {
      const product = await models.Product.create({
        name: `F2 Product ${label}`,
        slug: `${runId}-prod-${label}`,
        description: 'Isolated F2 integration test product.',
        categoryId: new Types.ObjectId(),
        createdBySellerId: seller._id,
        approvalStatus: 'APPROVED',
        isActive: true,
        imageAssetIds: [],
      });
      productId = product._id as Types.ObjectId;
      createdIds.products.push(productId);
    }

    let variantId: Types.ObjectId | undefined;
    if (opts.withVariant) {
      const variant = await models.ProductVariant.create({
        productId,
        variantCode: `${runId.toUpperCase()}-${label.toUpperCase()}`,
        attributes: { colour: label },
        colour: label,
        isActive: opts.variantActive ?? true,
      });
      variantId = variant._id as Types.ObjectId;
      createdIds.variants.push(variantId);
    }

    const listing = await models.SellerListing.create({
      productId,
      variantId: variantId ?? null,
      sellerId: seller._id,
      sellerSku: `F2-${runId.toUpperCase()}-${label.toUpperCase()}`,
      mrpPaise: opts.mrpPaise ?? 100000,
      sellingPricePaise: opts.pricePaise ?? 80000,
      currency: 'INR',
      listingStatus: opts.listingStatus ?? 'ACTIVE',
      returnWindowDays: 7,
    });
    createdIds.listings.push(listing._id as Types.ObjectId);

    const inventory = await models.Inventory.create({
      sellerId: seller._id,
      listingId: listing._id,
      availableQuantity: opts.stock,
      reservedQuantity: opts.reserved ?? 0,
      safetyStock: 2,
      version: 1,
    });
    createdIds.inventories.push(inventory._id as Types.ObjectId);

    return {
      ownerId: (owner._id as Types.ObjectId).toString(),
      sellerId: (seller._id as Types.ObjectId).toString(),
      svcId: (svc._id as Types.ObjectId).toString(),
      productId: productId.toString(),
      variantId: variantId?.toString() ?? null,
      listingId: (listing._id as Types.ObjectId).toString(),
      inventoryId: (inventory._id as Types.ObjectId).toString(),
    };
  }

  beforeAll(async () => {
    conn = await mongoose
      .createConnection(testUri!, {
        dbName: 'skinfinity_test',
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();

    // MANDATORY SAFETY GUARD: never run destructive/concurrency tests outside skinfinity_test
    const activeDbName = conn.db?.databaseName;
    if (activeDbName !== 'skinfinity_test') {
      throw new Error(`ABORTING F2 TESTS: expected skinfinity_test, got ${activeDbName}`);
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
    const Coupon = m('Coupon', CouponSchema, COLLECTIONS.COUPONS);
    const CouponRedemption = m('CouponRedemption', CouponRedemptionSchema, COLLECTIONS.COUPON_REDEMPTIONS);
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
    };
    const configService = {
      get: (key: string) => configValues[key],
    } as unknown as ConfigService<AppEnv, true>;
    const txService = new TransactionService(conn);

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

    sellerPortal = new SellerPortalService(
      Seller as never,
      {} as never,
      Serviceability as never,
      {} as never,
      {} as never,
      {} as never,
      Product as never,
      Variant as never,
      Listing as never,
      Inventory as never,
      Movement as never,
      {} as never,
      Notification as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );
  }, 30000);

  afterAll(async () => {
    if (!conn) return;
    try {
      if (conn.db?.databaseName === 'skinfinity_test') {
        console.info('\n=== F2 CONCURRENCY RACE REPORT ===');
        console.table(raceReport);

        const userIds = createdIds.users;
        const sellerIds = createdIds.sellers;
        const listingIds = createdIds.listings;

        if (userIds.length > 0) {
          const orders = await models.Order.find({ buyerId: { $in: userIds } }).select('_id').lean();
          const orderIds = orders.map((o) => o._id);
          await Promise.all([
            models.OrderStatusHistory.deleteMany({ entityId: { $in: orderIds } }),
            models.SellerOrder.deleteMany({ parentOrderId: { $in: orderIds } }),
            models.PaymentAttempt.deleteMany({ orderId: { $in: orderIds } }),
            models.Payment.deleteMany({ parentOrderId: { $in: orderIds } }),
            models.InventoryReservation.deleteMany({ buyerId: { $in: userIds } }),
            models.InventoryMovement.deleteMany({ sellerId: { $in: sellerIds } }),
            models.OutboxEvent.deleteMany({ aggregateId: { $in: orderIds } }),
            models.Notification.deleteMany({ recipientUserId: { $in: userIds } }),
            models.AuditLog.deleteMany({ actorUserId: { $in: userIds } }),
            models.CheckoutSession.deleteMany({ buyerId: { $in: userIds } }),
            models.Cart.deleteMany({ buyerId: { $in: userIds } }),
            models.Order.deleteMany({ buyerId: { $in: userIds } }),
          ]);
        }

        await Promise.all([
          models.Inventory.deleteMany({ _id: { $in: createdIds.inventories } }),
          models.SellerListing.deleteMany({ _id: { $in: listingIds } }),
          models.ProductVariant.deleteMany({ _id: { $in: createdIds.variants } }),
          models.Product.deleteMany({ _id: { $in: createdIds.products } }),
          models.SellerServiceability.deleteMany({ _id: { $in: createdIds.serviceability } }),
          models.Seller.deleteMany({ _id: { $in: sellerIds } }),
          models.Address.deleteMany({ _id: { $in: createdIds.addresses } }),
          models.User.deleteMany({ _id: { $in: userIds } }),
        ]);
      }
    } finally {
      await conn.close();
    }
  }, 30000);

  async function runReservationRace(scenario: string, initialStock: number, parallelBuyers: number) {
    const { listingId, inventoryId } = await createSellerAndListing(`race-${scenario}`, { stock: initialStock });
    const buyers = await Promise.all(
      Array.from({ length: parallelBuyers }, (_, i) => createBuyer(`${scenario}-${i}`)),
    );
    const quotes = await Promise.all(
      buyers.map((b) =>
        commerce.createCheckoutQuote(b.userId, {
          addressId: b.addressId,
          buyNowItem: { listingId, quantity: 1 },
        }),
      ),
    );

    const results = await Promise.allSettled(
      buyers.map((b, i) =>
        commerce.placeOrder(b.userId, quotes[i].sessionId, `${runId}-${scenario}-key-${i}`),
      ),
    );

    const accepted = results.filter((r) => r.status === 'fulfilled').length;
    const rejected = results.filter((r) => r.status === 'rejected').length;
    const inv = (await models.Inventory.findById(inventoryId).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    const oversold = Math.max(0, accepted - initialStock);

    raceReport.push({
      scenario,
      initialStock,
      parallelBuyers,
      accepted,
      rejected,
      finalAvailable: inv.availableQuantity,
      finalReserved: inv.reservedQuantity,
      oversold,
    });

    expect(oversold).toBe(0);
    expect(accepted + rejected).toBe(parallelBuyers);
    expect(accepted).toBeGreaterThanOrEqual(1);
    expect(inv.availableQuantity).toBeGreaterThanOrEqual(0);
    expect(inv.reservedQuantity).toBe(accepted);
    expect(inv.availableQuantity + inv.reservedQuantity).toBe(initialStock);
    // At <= 20 parallel buyers on Atlas M0, all available units should allocate cleanly within 8 retries.
    // At 50-way single-document contention, MongoDB WriteConflicts may reject excess requests safely (no oversell).
    if (parallelBuyers <= 20) {
      expect(accepted).toBe(initialStock);
      expect(rejected).toBe(parallelBuyers - initialStock);
      expect(inv.availableQuantity).toBe(0);
    }
  }

  it('guards against overselling: 1 unit / 10 parallel buyers', async () => {
    await runReservationRace('1u-10b', 1, 10);
  }, 30000);

  it('guards against overselling: 5 units / 20 parallel buyers', async () => {
    await runReservationRace('5u-20b', 5, 20);
  }, 45000);

  it('guards against overselling: 10 units / 50 parallel buyers', async () => {
    await runReservationRace('10u-50b', 10, 50);
  }, 90000);

  it('isolates inventory across multiple variants of the same product', async () => {
    const varA = await createSellerAndListing('var-red', { stock: 2, withVariant: true });
    const varB = await createSellerAndListing('var-blue', {
      stock: 3,
      withVariant: true,
      productId: new Types.ObjectId(varA.productId),
    });
    const buyersA = await Promise.all(Array.from({ length: 5 }, (_, i) => createBuyer(`va-${i}`)));
    const buyersB = await Promise.all(Array.from({ length: 5 }, (_, i) => createBuyer(`vb-${i}`)));

    const [quotesA, quotesB] = await Promise.all([
      Promise.all(buyersA.map((b) => commerce.createCheckoutQuote(b.userId, { addressId: b.addressId, buyNowItem: { listingId: varA.listingId, quantity: 1 } }))),
      Promise.all(buyersB.map((b) => commerce.createCheckoutQuote(b.userId, { addressId: b.addressId, buyNowItem: { listingId: varB.listingId, quantity: 1 } }))),
    ]);

    const [resA, resB] = await Promise.all([
      Promise.allSettled(buyersA.map((b, i) => commerce.placeOrder(b.userId, quotesA[i].sessionId, `${runId}-va-${i}`))),
      Promise.allSettled(buyersB.map((b, i) => commerce.placeOrder(b.userId, quotesB[i].sessionId, `${runId}-vb-${i}`))),
    ]);

    expect(resA.filter((r) => r.status === 'fulfilled').length).toBe(2);
    expect(resB.filter((r) => r.status === 'fulfilled').length).toBe(3);

    const invA = (await models.Inventory.findById(varA.inventoryId).lean()) as unknown as { availableQuantity: number; reservedQuantity: number };
    const invB = (await models.Inventory.findById(varB.inventoryId).lean()) as unknown as { availableQuantity: number; reservedQuantity: number };
    expect(invA).toMatchObject({ availableQuantity: 0, reservedQuantity: 2 });
    expect(invB).toMatchObject({ availableQuantity: 0, reservedQuantity: 3 });
  }, 45000);

  it('handles 10 parallel +2 stock adjustments accurately (10 -> 30)', async () => {
    const { ownerId, sellerId, inventoryId } = await createSellerAndListing('adj-add', { stock: 10 });
    const ctx = { userId: ownerId, sellerId, sellerRole: 'SELLER_OWNER', permissionCodes: ['inventory.manage'] } as never;
    const invObjId = new Types.ObjectId(inventoryId);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        sellerPortal.adjustInventory(ctx, invObjId, { delta: 2, reason: `Parallel restock ${i}` }),
      ),
    );

    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(10);
    const inv = (await models.Inventory.findById(inventoryId).lean()) as unknown as { availableQuantity: number };
    expect(inv.availableQuantity).toBe(30);

    const movements = await models.InventoryMovement.find({ inventoryId: invObjId }).lean();
    expect(movements.length).toBe(10);
    // Check that movement deltas accurately account for every unit without relying on stale `before`
    for (const mv of movements) {
      const m = mv as unknown as { newQuantity: number; previousQuantity: number };
      expect(m.newQuantity - m.previousQuantity).toBe(2);
    }
  }, 30000);

  it('protects reservedQuantity under simultaneous stock reductions', async () => {
    const { ownerId, sellerId, inventoryId } = await createSellerAndListing('adj-rem', { stock: 3, reserved: 4 });
    const ctx = { userId: ownerId, sellerId, sellerRole: 'SELLER_OWNER', permissionCodes: ['inventory.manage'] } as never;
    const invObjId = new Types.ObjectId(inventoryId);

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        sellerPortal.adjustInventory(ctx, invObjId, { delta: -2, reason: `Parallel remove ${i}` }),
      ),
    );

    expect(results.filter((r) => r.status === 'fulfilled').length).toBe(1);
    expect(results.filter((r) => r.status === 'rejected').length).toBe(4);
    const inv = (await models.Inventory.findById(inventoryId).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    expect(inv.availableQuantity).toBe(1);
    expect(inv.reservedQuantity).toBe(4);
  }, 30000);

  it('prevents negative stock when buyer checkout races seller stock reduction', async () => {
    const { ownerId, sellerId, listingId, inventoryId } = await createSellerAndListing('race-co-adj', { stock: 1 });
    const buyer = await createBuyer('co-adj');
    const quote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId, quantity: 1 },
    });
    const ctx = { userId: ownerId, sellerId, sellerRole: 'SELLER_OWNER', permissionCodes: ['inventory.manage'] } as never;

    const results = await Promise.allSettled([
      commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-co-adj-key`),
      sellerPortal.adjustInventory(ctx, new Types.ObjectId(inventoryId), { delta: -1, reason: 'Concurrent removal' }),
    ]);

    const succeeded = results.filter((r) => r.status === 'fulfilled').length;
    expect(succeeded).toBe(1);

    const inv = (await models.Inventory.findById(inventoryId).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    expect(inv.availableQuantity).toBeGreaterThanOrEqual(0);
    expect(inv.availableQuantity + inv.reservedQuantity).toBeLessThanOrEqual(1);
  }, 30000);

  it('preserves Buy Now cart isolation, multi-seller split, and address snapshot immutability', async () => {
    const s1 = await createSellerAndListing('ms-1', { stock: 5 });
    const s2 = await createSellerAndListing('ms-2', { stock: 5 });
    const buyer = await createBuyer('ms-buyer');

    // Add s1 to cart first
    await commerce.addCartItem(buyer.userId, s1.listingId, 1);

    // Buy Now s2 must NOT clear s1 from cart
    const bnQuote = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: s2.listingId, quantity: 1 },
    });
    const bnOrder = await commerce.placeOrder(buyer.userId, bnQuote.sessionId, `${runId}-bn-key`);
    expect(bnOrder.sellerOrders.length).toBe(1);

    const cartAfterBn = await commerce.getCart(buyer.userId);
    expect(cartAfterBn.items.some((i) => i.listingId === s1.listingId)).toBe(true);

    // Mutate saved address after order placement — snapshot must remain immutable
    await models.Address.updateOne({ _id: new Types.ObjectId(buyer.addressId) }, { $set: { addressLine1: 'MUTATED ADDRESS 999' } });
    const reloadedOrder = await commerce.getBuyerOrderById(buyer.userId, bnOrder.id);
    expect((reloadedOrder.deliveryAddressSnapshot as { addressLine1: string }).addressLine1).not.toBe('MUTATED ADDRESS 999');

    // Mutate product name & listing price — historical snapshot must remain immutable
    await models.Product.updateOne({ _id: new Types.ObjectId(s2.productId) }, { $set: { name: 'MUTATED NAME' } });
    await models.SellerListing.updateOne({ _id: new Types.ObjectId(s2.listingId) }, { $set: { sellingPricePaise: 999999 } });
    const reloadedOrder2 = await commerce.getBuyerOrderById(buyer.userId, bnOrder.id);
    const snap = (reloadedOrder2.itemSnapshots as Array<{ productTitle: string; unitSellingPricePaise: number }>)[0];
    expect(snap.productTitle).not.toBe('MUTATED NAME');
    expect(snap.unitSellingPricePaise).toBe(80000);
  }, 30000);

  it('enforces checkout idempotency for repeated, concurrent, and incompatible key reuse', async () => {
    const s = await createSellerAndListing('idem', { stock: 5 });
    const buyer = await createBuyer('idem-b');
    const q1 = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: s.listingId, quantity: 1 },
    });
    const idemKey = `${runId}-idem-same-key`;

    // Concurrent calls with same key + same session
    const [r1, r2] = await Promise.allSettled([
      commerce.placeOrder(buyer.userId, q1.sessionId, idemKey),
      commerce.placeOrder(buyer.userId, q1.sessionId, idemKey),
    ]);
    const ok1 = r1.status === 'fulfilled' ? r1.value : null;
    const ok2 = r2.status === 'fulfilled' ? r2.value : null;
    const primaryOrder = ok1 ?? ok2;
    expect(primaryOrder).toBeTruthy();
    if (ok1 && ok2) {
      expect(ok1.id).toBe(ok2.id);
    }

    // Sequential replay returns same order
    const replay = await commerce.placeOrder(buyer.userId, q1.sessionId, idemKey);
    expect(replay.id).toBe(primaryOrder!.id);

    // Incompatible reuse: SAME key with DIFFERENT session MUST reject with ConflictException
    const q2 = await commerce.createCheckoutQuote(buyer.userId, {
      addressId: buyer.addressId,
      buyNowItem: { listingId: s.listingId, quantity: 1 },
    });
    await expect(commerce.placeOrder(buyer.userId, q2.sessionId, idemKey)).rejects.toThrow();

    const inv = (await models.Inventory.findById(s.inventoryId).lean()) as unknown as { reservedQuantity: number };
    expect(inv.reservedQuantity).toBe(1);
  }, 30000);

  it('enforces direct backend eligibility checks', async () => {
    const buyer = await createBuyer('elig-b', '560001');
    const otherBuyer = await createBuyer('elig-other', '560001');
    const deactVar = await createSellerAndListing('deact-var', { stock: 5, withVariant: true, variantActive: false });
    const inactiveList = await createSellerAndListing('inact-list', { stock: 5, listingStatus: 'INACTIVE' });
    const suspendedSeller = await createSellerAndListing('susp-sell', { stock: 5, sellerStatus: 'SUSPENDED' });
    const unsvcSeller = await createSellerAndListing('unsvc', { stock: 5, pinCodes: ['110001'] });
    const lowStock = await createSellerAndListing('low-stk', { stock: 1 });

    // Other buyer's address
    await expect(
      commerce.createCheckoutQuote(buyer.userId, { addressId: otherBuyer.addressId, buyNowItem: { listingId: lowStock.listingId, quantity: 1 } }),
    ).rejects.toThrow();

    // Invalid quantities
    await expect(commerce.addCartItem(buyer.userId, lowStock.listingId, 0)).rejects.toThrow();
    await expect(commerce.addCartItem(buyer.userId, lowStock.listingId, -2)).rejects.toThrow();

    // Deactivated variant, inactive listing, suspended seller, insufficient stock, unserviceable PIN
    const qDeact = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: deactVar.listingId, quantity: 1 } });
    expect(qDeact.hasUnavailableItems).toBe(true);
    await expect(commerce.placeOrder(buyer.userId, qDeact.sessionId, `${runId}-deact-key`)).rejects.toThrow();

    const qInact = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: inactiveList.listingId, quantity: 1 } });
    expect(qInact.hasUnavailableItems).toBe(true);
    await expect(commerce.placeOrder(buyer.userId, qInact.sessionId, `${runId}-inact-key`)).rejects.toThrow();

    const qSusp = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: suspendedSeller.listingId, quantity: 1 } });
    expect(qSusp.hasUnavailableItems).toBe(true);
    await expect(commerce.placeOrder(buyer.userId, qSusp.sessionId, `${runId}-susp-key`)).rejects.toThrow();

    const qUnsvc = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: unsvcSeller.listingId, quantity: 1 } });
    expect(qUnsvc.hasUnserviceableItems).toBe(true);
    await expect(commerce.placeOrder(buyer.userId, qUnsvc.sessionId, `${runId}-unsvc-key`)).rejects.toThrow();
  }, 30000);

  it('rejects checkout if price or delivery rules changed after quote generation', async () => {
    const s = await createSellerAndListing('chg', { stock: 5, pricePaise: 50000, shippingChargePaise: 4900 });
    const buyer = await createBuyer('chg-b');

    // Price change
    const qPrice = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: s.listingId, quantity: 1 } });
    await models.SellerListing.updateOne({ _id: new Types.ObjectId(s.listingId) }, { $set: { sellingPricePaise: 55000 } });
    await expect(commerce.placeOrder(buyer.userId, qPrice.sessionId, `${runId}-chg-p`)).rejects.toThrow();

    // Delivery shipping fee change
    const qShip = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: s.listingId, quantity: 1 } });
    await models.SellerServiceability.updateOne({ _id: new Types.ObjectId(s.svcId) }, { $set: { shippingChargePaise: 9900 } });
    await expect(commerce.placeOrder(buyer.userId, qShip.sessionId, `${runId}-chg-s`)).rejects.toThrow();

    // Delivery rule removed
    const qRem = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: s.listingId, quantity: 1 } });
    await models.SellerServiceability.updateOne({ _id: new Types.ObjectId(s.svcId) }, { $set: { isActive: false } });
    await expect(commerce.placeOrder(buyer.userId, qRem.sessionId, `${runId}-chg-r`)).rejects.toThrow();
  }, 30000);

  it('rolls back completely when second item fails reservation inside multi-item checkout', async () => {
    const item1 = await createSellerAndListing('rb-1', { stock: 2 });
    const item2 = await createSellerAndListing('rb-2', { stock: 1 });
    const buyer = await createBuyer('rb-b');

    await commerce.addCartItem(buyer.userId, item1.listingId, 1);
    await commerce.addCartItem(buyer.userId, item2.listingId, 1);
    const quote = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId });

    // Drain item2 after quote so item1 reservation succeeds first then item2 fails
    await models.Inventory.updateOne({ _id: new Types.ObjectId(item2.inventoryId) }, { $set: { availableQuantity: 0 } });

    await expect(commerce.placeOrder(buyer.userId, quote.sessionId, `${runId}-rb-key`)).rejects.toThrow();

    const inv1 = (await models.Inventory.findById(item1.inventoryId).lean()) as unknown as { availableQuantity: number; reservedQuantity: number };
    expect(inv1.availableQuantity).toBe(2);
    expect(inv1.reservedQuantity).toBe(0);

    const orphanReservations = await models.InventoryReservation.countDocuments({ checkoutSessionId: new Types.ObjectId(quote.sessionId) });
    expect(orphanReservations).toBe(0);
    const orphanOrders = await models.Order.countDocuments({ buyerId: new Types.ObjectId(buyer.userId) });
    expect(orphanOrders).toBe(0);
  }, 30000);

  it('expires overdue unpaid reservations idempotently and protects paid orders', async () => {
    const s = await createSellerAndListing('exp', { stock: 3 });
    const buyer = await createBuyer('exp-b');

    // Order 1: unpaid & overdue
    const q1 = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: s.listingId, quantity: 1 } });
    const o1 = await commerce.placeOrder(buyer.userId, q1.sessionId, `${runId}-exp-1`);
    await models.InventoryReservation.updateMany({ orderId: new Types.ObjectId(o1.id) }, { $set: { expiresAt: new Date(Date.now() - 60_000) } });

    // Payment after expiry MUST be rejected
    await expect(commerce.simulatePayment(buyer.userId, o1.id, 'SIMULATED_SUCCESS')).rejects.toThrow();

    // Concurrent expiry jobs MUST release stock exactly once
    await Promise.all([
      commerce.expireOverdueReservations(100),
      commerce.expireOverdueReservations(100),
    ]);

    const invAfterExp = (await models.Inventory.findById(s.inventoryId).lean()) as unknown as { availableQuantity: number; reservedQuantity: number };
    expect(invAfterExp.availableQuantity).toBe(3);
    expect(invAfterExp.reservedQuantity).toBe(0);

    const o1Reloaded = await commerce.getBuyerOrderById(buyer.userId, o1.id);
    expect(o1Reloaded.orderStatus).toBe('CANCELLED');

    // Order 2: paid order with past expiresAt MUST NOT be expired
    const q2 = await commerce.createCheckoutQuote(buyer.userId, { addressId: buyer.addressId, buyNowItem: { listingId: s.listingId, quantity: 1 } });
    const o2 = await commerce.placeOrder(buyer.userId, q2.sessionId, `${runId}-exp-2`);
    await commerce.simulatePayment(buyer.userId, o2.id, 'SIMULATED_SUCCESS');
    await models.InventoryReservation.updateMany({ orderId: new Types.ObjectId(o2.id) }, { $set: { expiresAt: new Date(Date.now() - 60_000) } });
    await commerce.expireOverdueReservations(100);
    const o2Reloaded = await commerce.getBuyerOrderById(buyer.userId, o2.id);
    expect(o2Reloaded.orderStatus).toBe('CONFIRMED');
  }, 30000);

  it('enforces cross-account authorization on buyer and seller orders', async () => {
    const sA = await createSellerAndListing('auth-a', { stock: 2 });
    const sB = await createSellerAndListing('auth-b', { stock: 2 });
    const bA = await createBuyer('auth-ba');
    const bB = await createBuyer('auth-bb');

    const q = await commerce.createCheckoutQuote(bA.userId, { addressId: bA.addressId, buyNowItem: { listingId: sA.listingId, quantity: 1 } });
    const order = await commerce.placeOrder(bA.userId, q.sessionId, `${runId}-auth-key`);

    await expect(commerce.getBuyerOrderById(bB.userId, order.id)).rejects.toThrow();
    await expect(commerce.getSellerOrderById(sB.sellerId, order.sellerOrders[0].id)).rejects.toThrow();
  }, 30000);
});
