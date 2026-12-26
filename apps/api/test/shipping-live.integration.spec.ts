import '../src/config/load-env';
import mongoose, { Types } from 'mongoose';
import { TransactionService } from '../src/database/transaction.service';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { NotificationSchema } from '../src/modules/notifications/schemas/notification.schema';
import { OrderStatusHistorySchema } from '../src/modules/orders/schemas/order-status-history.schema';
import { OrderSchema } from '../src/modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../src/modules/orders/schemas/seller-order.schema';
import { ShipmentEventSchema } from '../src/modules/shipping/schemas/shipment-event.schema';
import { ShipmentSchema } from '../src/modules/shipping/schemas/shipment.schema';
import { ShippingService } from '../src/modules/shipping/shipping.service';
import { FileAssetSchema } from '../src/modules/storage/schemas/file-asset.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Phase 12 Live MongoDB Seller-Managed Delivery & Concurrency', () => {
  const runId = Date.now().toString(36);
  let conn: mongoose.Connection;
  let shipping: ShippingService;

  let buyerId: Types.ObjectId;
  let otherBuyerId: Types.ObjectId;
  let sellerAId: Types.ObjectId;
  let sellerBId: Types.ObjectId;
  let parentOrderId: Types.ObjectId;
  let sellerOrderAId: Types.ObjectId;
  let sellerOrderBId: Types.ObjectId;
  let listingAId: string;
  let listingBId: string;

  beforeAll(async () => {
    conn = await mongoose.createConnection(testUri!, {
      dbName: 'skinfinity_test',
      serverSelectionTimeoutMS: 5000,
    }).asPromise();

    const m = (name: string, schema: mongoose.Schema, collection: string): mongoose.Model<Record<string, unknown>> =>
      conn.model<Record<string, unknown>>(name, schema, collection);

    const Shipment = m('Shipment', ShipmentSchema, COLLECTIONS.SHIPMENTS);
    const ShipmentEvent = m('ShipmentEvent', ShipmentEventSchema, COLLECTIONS.SHIPMENT_EVENTS);
    const Order = m('Order', OrderSchema, COLLECTIONS.ORDERS);
    const SellerOrder = m('SellerOrder', SellerOrderSchema, COLLECTIONS.SELLER_ORDERS);
    const OrderStatusHistory = m('OrderStatusHistory', OrderStatusHistorySchema, COLLECTIONS.ORDER_STATUS_HISTORY);
    const FileAsset = m('FileAsset', FileAssetSchema, COLLECTIONS.FILE_ASSETS);
    const Notification = m('Notification', NotificationSchema, COLLECTIONS.NOTIFICATIONS);
    const AuditLog = m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);

    const txService = new TransactionService(conn);
    shipping = new ShippingService(
      txService,
      Shipment as never,
      ShipmentEvent as never,
      Order as never,
      SellerOrder as never,
      OrderStatusHistory as never,
      FileAsset as never,
      Notification as never,
      AuditLog as never,
    );

    buyerId = new Types.ObjectId();
    otherBuyerId = new Types.ObjectId();
    sellerAId = new Types.ObjectId();
    sellerBId = new Types.ObjectId();
    listingAId = new Types.ObjectId().toString();
    listingBId = new Types.ObjectId().toString();

    const parent = await Order.create({
      orderNumber: `P12-${runId.toUpperCase()}`,
      buyerId,
      contactSnapshot: { fullName: 'Test Buyer' },
      billingAddressSnapshot: { pinCode: '560001' },
      deliveryAddressSnapshot: { pinCode: '560001' },
      itemSnapshots: [],
      currency: 'INR',
      subtotalPaise: 90000,
      discountPaise: 0,
      shippingPaise: 0,
      taxPaise: 0,
      grandTotalPaise: 90000,
      paymentStatus: 'CAPTURED',
      orderStatus: 'CONFIRMED',
    });
    parentOrderId = parent._id as Types.ObjectId;

    const [soA, soB] = await SellerOrder.create([
      {
        parentOrderId,
        sellerOrderNumber: `P12-${runId.toUpperCase()}-A`,
        sellerId: sellerAId,
        buyerId,
        itemSnapshots: [{ listingId: listingAId, productTitle: 'Serum A', quantity: 3 }],
        subtotalPaise: 60000,
        allocatedDiscountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 0,
        commissionBasisPoints: 0,
        sellerPayablePaise: 60000,
        currency: 'INR',
        orderStatus: 'CONFIRMED',
      },
      {
        parentOrderId,
        sellerOrderNumber: `P12-${runId.toUpperCase()}-B`,
        sellerId: sellerBId,
        buyerId,
        itemSnapshots: [{ listingId: listingBId, productTitle: 'Cream B', quantity: 1 }],
        subtotalPaise: 30000,
        allocatedDiscountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        commissionPaise: 0,
        commissionBasisPoints: 0,
        sellerPayablePaise: 30000,
        currency: 'INR',
        orderStatus: 'CONFIRMED',
      },
    ]);
    sellerOrderAId = soA._id as Types.ObjectId;
    sellerOrderBId = soB._id as Types.ObjectId;
  }, 30_000);

  afterAll(async () => {
    if (conn) await conn.close();
  });

  it('prevents overshipment across concurrent partial shipment creation (3 units, 2 + 2)', async () => {
    const results = await Promise.allSettled([
      shipping.createShipment(sellerAId.toString(), sellerAId.toString(), sellerOrderAId.toString(), {
        shippingMethod: 'SELF_DELIVERY',
        items: [{ listingId: listingAId, quantity: 2 }],
      }),
      shipping.createShipment(sellerAId.toString(), sellerAId.toString(), sellerOrderAId.toString(), {
        shippingMethod: 'SELF_DELIVERY',
        items: [{ listingId: listingAId, quantity: 2 }],
      }),
    ]);

    const ok = results.filter((r) => r.status === 'fulfilled');
    const fail = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(fail).toHaveLength(1);
  }, 30_000);

  it('runs full multi-seller delivery, failure/reattempt, RTO, and buyer confirmation flow', async () => {
    // Reject unsafe javascript: tracking URL
    await expect(
      shipping.createShipment(sellerBId.toString(), sellerBId.toString(), sellerOrderBId.toString(), {
        shippingMethod: 'COURIER',
        trackingUrl: 'javascript:alert(1)',
        items: [{ listingId: listingBId, quantity: 1 }],
      }),
    ).rejects.toThrow();

    // Seller B creates valid shipment, dispatches, fails, schedules reattempt, reports delivered
    const shpB = await shipping.createShipment(sellerBId.toString(), sellerBId.toString(), sellerOrderBId.toString(), {
      shippingMethod: 'COURIER',
      courierName: 'Example Courier',
      trackingNumber: `AWB-${runId}`,
      trackingUrl: `https://track.example.com/${runId}`,
      items: [{ listingId: listingBId, quantity: 1 }],
    });

    await shipping.markReadyToShip(sellerBId.toString(), sellerBId.toString(), shpB.id);
    await shipping.dispatchShipment(sellerBId.toString(), sellerBId.toString(), shpB.id);
    await shipping.reportFailure(sellerBId.toString(), sellerBId.toString(), shpB.id, {
      reason: 'CUSTOMER_UNAVAILABLE',
      notes: 'Door closed',
    });
    await shipping.scheduleReattempt(sellerBId.toString(), sellerBId.toString(), shpB.id);
    const reported = await shipping.reportDelivered(sellerBId.toString(), sellerBId.toString(), shpB.id);

    // Seller-reported delivery is SELLER_MARKED only — NOT BUYER_CONFIRMED
    expect(reported.status).toBe('DELIVERED');
    expect(reported.deliveryConfirmationStatus).toBe('SELLER_MARKED');

    // Cross-seller isolation: Seller A cannot view Seller B's shipment
    await expect(shipping.getSellerShipmentById(sellerAId.toString(), shpB.id)).rejects.toThrow();

    // Cross-buyer isolation: other buyer cannot confirm delivery
    await expect(shipping.confirmDeliveryByBuyer(otherBuyerId.toString(), parentOrderId.toString(), shpB.id)).rejects.toThrow();

    // Actual buyer confirms receipt
    const confirmed = await shipping.confirmDeliveryByBuyer(buyerId.toString(), parentOrderId.toString(), shpB.id);
    expect(confirmed?.deliveryConfirmationStatus).toBe('BUYER_CONFIRMED');

    const sellerOrderB = (await conn.model('SellerOrder').findById(sellerOrderBId).lean()) as unknown as {
      orderStatus: string;
    };
    expect(sellerOrderB.orderStatus).toBe('DELIVERED');
  }, 30_000);
});
