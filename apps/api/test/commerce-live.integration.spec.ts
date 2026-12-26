import '../src/config/load-env';
import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose, { Types } from 'mongoose';
import { TransactionService } from '../src/database/transaction.service';
import { COLLECTIONS } from '../src/database/database.constants';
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
import { SellerServiceabilitySchema } from '../src/modules/sellers/schemas/seller-serviceability.schema';
import { SellerSchema } from '../src/modules/sellers/schemas/seller.schema';
import { CartSchema } from '../src/modules/shopping/schemas/cart.schema';
import { CheckoutSessionSchema } from '../src/modules/shopping/schemas/checkout-session.schema';
import { AddressSchema } from '../src/modules/users/schemas/address.schema';
import { UserSchema } from '../src/modules/users/schemas/user.schema';
import type { AppEnv } from '../src/config/env.validation';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Phase 10 Live MongoDB Commerce Integration & Concurrency', () => {
  const runId = Date.now().toString(36);
  let conn: mongoose.Connection;
  let service: CommerceService;

  let buyerAId: Types.ObjectId;
  let buyerBId: Types.ObjectId;
  let addressAId: Types.ObjectId;
  let addressBId: Types.ObjectId;
  let sellerAId: Types.ObjectId;
  let sellerBId: Types.ObjectId;
  let listingAId: Types.ObjectId;
  let listingBId: Types.ObjectId;
  let lastUnitListingId: Types.ObjectId;
  let couponCode: string;

  beforeAll(async () => {
    conn = await mongoose.createConnection(testUri!, {
      dbName: 'skinfinity_test',
      serverSelectionTimeoutMS: 5000,
    }).asPromise();

    const m = (name: string, schema: mongoose.Schema, collection: string): mongoose.Model<Record<string, unknown>> =>
      conn.model<Record<string, unknown>>(name, schema, collection);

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
      ENABLE_PAYMENT_SIMULATOR: true,
      INVENTORY_EXPIRY_BATCH_SIZE: 50,
    };
    const fakeConfig = {
      get: (key: string) => configValues[key],
    } as unknown as ConfigService<AppEnv, true>;

    const txService = new TransactionService(conn);
    service = new CommerceService(
      fakeConfig,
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

    const [buyerA, buyerB] = await User.create([
      {
        fullName: 'Test Buyer A',
        email: `p10-a-${runId}@example.test`,
        normalizedEmail: `p10-a-${runId}@example.test`,
        passwordHash: 'not-used-in-direct-service-test',
        roles: ['BUYER'],
        accountStatus: 'ACTIVE',
      },
      {
        fullName: 'Test Buyer B',
        email: `p10-b-${runId}@example.test`,
        normalizedEmail: `p10-b-${runId}@example.test`,
        passwordHash: 'not-used-in-direct-service-test',
        roles: ['BUYER'],
        accountStatus: 'ACTIVE',
      },
    ]);
    buyerAId = buyerA._id as Types.ObjectId;
    buyerBId = buyerB._id as Types.ObjectId;

    const [addrA, addrB] = await Address.create([
      {
        userId: buyerAId,
        recipientName: 'Buyer A',
        phone: '9876543210',
        addressLine1: '10 Test Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560001',
        country: 'IN',
        addressType: 'HOME',
        isDefault: true,
      },
      {
        userId: buyerBId,
        recipientName: 'Buyer B',
        phone: '9876543211',
        addressLine1: '20 Test Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560001',
        country: 'IN',
        addressType: 'HOME',
        isDefault: true,
      },
    ]);
    addressAId = addrA._id as Types.ObjectId;
    addressBId = addrB._id as Types.ObjectId;

    const [sellerA, sellerB] = await Seller.create([
      {
        ownerUserId: buyerAId,
        businessName: `Seller A ${runId}`,
        storeName: `Seller A Store ${runId}`,
        storeSlug: `seller-a-${runId}`,
        businessType: 'INDIVIDUAL',
        contactEmail: `sa-${runId}@example.test`,
        verificationStatus: 'APPROVED',
        accountStatus: 'ACTIVE',
      },
      {
        ownerUserId: buyerBId,
        businessName: `Seller B ${runId}`,
        storeName: `Seller B Store ${runId}`,
        storeSlug: `seller-b-${runId}`,
        businessType: 'INDIVIDUAL',
        contactEmail: `sb-${runId}@example.test`,
        verificationStatus: 'APPROVED',
        accountStatus: 'ACTIVE',
      },
    ]);
    sellerAId = sellerA._id as Types.ObjectId;
    sellerBId = sellerB._id as Types.ObjectId;

    await Serviceability.create([
      {
        sellerId: sellerAId,
        pinCodes: ['560001'],
        shippingChargePaise: 5000,
        estimatedMinDays: 3,
        estimatedMaxDays: 5,
        isActive: true,
      },
      {
        sellerId: sellerBId,
        pinCodes: ['560001'],
        shippingChargePaise: 4000,
        estimatedMinDays: 5,
        estimatedMaxDays: 7,
        isActive: true,
      },
    ]);

    const categoryId = new Types.ObjectId();
    const product = await Product.create({
      name: `P10 Serum ${runId}`,
      slug: `p10-serum-${runId}`,
      description: 'Development test skincare serum',
      categoryId,
      createdBySellerId: sellerAId,
      approvalStatus: 'APPROVED',
    });

    const [la, lb, last] = await Listing.create([
      {
        sellerId: sellerAId,
        productId: product._id,
        sellerSku: `SKU-A-${runId}`,
        sellingPricePaise: 39900,
        mrpPaise: 49900,
        listingStatus: 'ACTIVE',
      },
      {
        sellerId: sellerBId,
        productId: product._id,
        sellerSku: `SKU-B-${runId}`,
        sellingPricePaise: 59900,
        mrpPaise: 69900,
        listingStatus: 'ACTIVE',
      },
      {
        sellerId: sellerAId,
        productId: product._id,
        sellerSku: `SKU-LAST-${runId}`,
        sellingPricePaise: 29900,
        mrpPaise: 39900,
        listingStatus: 'ACTIVE',
      },
    ]);
    listingAId = la._id as Types.ObjectId;
    listingBId = lb._id as Types.ObjectId;
    lastUnitListingId = last._id as Types.ObjectId;

    await Inventory.create([
      { sellerId: sellerAId, listingId: listingAId, availableQuantity: 10, reservedQuantity: 0 },
      { sellerId: sellerBId, listingId: listingBId, availableQuantity: 10, reservedQuantity: 0 },
      { sellerId: sellerAId, listingId: lastUnitListingId, availableQuantity: 1, reservedQuantity: 0 },
    ]);

    couponCode = `P10SAVE${runId.slice(-4)}`.toUpperCase();
    await Coupon.create({
      code: couponCode,
      discountType: 'FIXED',
      discountValue: 10000,
      minOrderAmountPaise: 50000,
      usageLimit: 10,
      perUserLimit: 1,
      startsAt: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 86_400_000),
      isActive: true,
    });
  }, 30_000);

  afterAll(async () => {
    if (conn) {
      await conn.close();
    }
  });

  it('prevents overselling when two buyers concurrently purchase the last 1 unit', async () => {
    const qA = await service.createCheckoutQuote(buyerAId.toString(), {
      addressId: addressAId.toString(),
      buyNowItem: { listingId: lastUnitListingId.toString(), quantity: 1 },
    });
    const qB = await service.createCheckoutQuote(buyerBId.toString(), {
      addressId: addressBId.toString(),
      buyNowItem: { listingId: lastUnitListingId.toString(), quantity: 1 },
    });

    const results = await Promise.allSettled([
      service.placeOrder(buyerAId.toString(), qA.sessionId, `race-a-${runId}`),
      service.placeOrder(buyerBId.toString(), qB.sessionId, `race-b-${runId}`),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason = (rejected[0] as PromiseRejectedResult).reason as { name?: string; code?: number };
    expect(reason instanceof ConflictException || reason?.code === 112 || reason?.name === 'MongoServerError').toBe(true);

    const inv = (await conn.model('Inventory').findOne({ listingId: lastUnitListingId }).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    expect(inv.availableQuantity).toBe(0);
    expect(inv.reservedQuantity).toBe(1);
  }, 30_000);

  it('executes full multi-seller checkout, idempotency, payment simulation, and isolated cancellation', async () => {
    // Buyer A adds Seller A (₹399 × 2) + Seller B (₹599 × 1) + ₹100 coupon
    await service.addCartItem(buyerAId.toString(), listingAId.toString(), 2);
    await service.addCartItem(buyerAId.toString(), listingBId.toString(), 1);

    const quote = await service.createCheckoutQuote(buyerAId.toString(), {
      addressId: addressAId.toString(),
      couponCode,
    });
    // Subtotal = 79800 + 59900 = 139700, Shipping = 5000 + 4000 = 9000, Discount = 10000 => 138700
    expect(quote.subtotalPaise).toBe(139700);
    expect(quote.shippingPaise).toBe(9000);
    expect(quote.discountPaise).toBe(10000);
    expect(quote.grandTotalPaise).toBe(138700);
    expect(quote.sellerGroups).toHaveLength(2);

    const idemKey = `multi-${runId}`;
    const order1 = await service.placeOrder(buyerAId.toString(), quote.sessionId, idemKey);
    const order2 = await service.placeOrder(buyerAId.toString(), quote.sessionId, idemKey);
    expect(order1.id).toBe(order2.id);
    expect(order1.sellerOrders).toHaveLength(2);

    // Check reserved inventory
    const invABefore = (await conn.model('Inventory').findOne({ listingId: listingAId }).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    expect(invABefore.availableQuantity).toBe(8);
    expect(invABefore.reservedQuantity).toBe(2);

    // Confirm simulated payment
    const payRes = await service.simulatePayment(buyerAId.toString(), order1.id, 'SIMULATED_SUCCESS');
    expect(payRes.paymentStatus).toBe('CAPTURED');
    expect(payRes.order.orderStatus).toBe('CONFIRMED');

    // Reserved cleared, available NOT decremented a second time
    const invAAfter = (await conn.model('Inventory').findOne({ listingId: listingAId }).lean()) as unknown as {
      availableQuantity: number;
      reservedQuantity: number;
    };
    expect(invAAfter.availableQuantity).toBe(8);
    expect(invAAfter.reservedQuantity).toBe(0);

    // Seller A accepts; Seller B rejects -> parent becomes PARTIALLY_CANCELLED
    const soA = payRes.order.sellerOrders!.find((s) => s.sellerId === sellerAId.toString())!;
    const soB = payRes.order.sellerOrders!.find((s) => s.sellerId === sellerBId.toString())!;

    await service.transitionSellerOrder(sellerAId.toString(), buyerAId.toString(), soA.id, 'ACCEPTED', 'Accepted');
    await service.transitionSellerOrder(sellerBId.toString(), buyerBId.toString(), soB.id, 'CANCELLED', 'Out of stock');

    // Seller A cannot view Seller B's order
    await expect(service.getSellerOrderById(sellerAId.toString(), soB.id)).rejects.toThrow();

    const finalOrder = await service.getBuyerOrderById(buyerAId.toString(), order1.id);
    expect(finalOrder.orderStatus).toBe('PARTIALLY_CANCELLED');

    // Seller B stock restored exactly once (10 - 1 + 1 = 10)
    const invBFinal = (await conn.model('Inventory').findOne({ listingId: listingBId }).lean()) as unknown as {
      availableQuantity: number;
    };
    expect(invBFinal.availableQuantity).toBe(10);
  }, 30_000);
});
