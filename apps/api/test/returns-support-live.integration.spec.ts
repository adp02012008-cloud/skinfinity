import '../src/config/load-env';
import mongoose, { Types } from 'mongoose';
import { TransactionService } from '../src/database/transaction.service';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { InventoryMovementSchema } from '../src/modules/inventory/schemas/inventory-movement.schema';
import { InventorySchema } from '../src/modules/inventory/schemas/inventory.schema';
import { NotificationSchema } from '../src/modules/notifications/schemas/notification.schema';
import { OrderSchema } from '../src/modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../src/modules/orders/schemas/seller-order.schema';
import { RefundSchema } from '../src/modules/payments/schemas/refund.schema';
import { ReturnsSupportService } from '../src/modules/returns/returns-support.service';
import { DisputeSchema } from '../src/modules/returns/schemas/dispute.schema';
import { ReturnRequestSchema } from '../src/modules/returns/schemas/return.schema';
import { SupportMessageSchema } from '../src/modules/support/schemas/support-message.schema';
import { SupportTicketSchema } from '../src/modules/support/schemas/support-ticket.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Phase 13 Live MongoDB Returns, Restock, Support & Disputes', () => {
  const runId = Date.now().toString(36);
  let conn: mongoose.Connection;
  let service: ReturnsSupportService;

  let buyerId: Types.ObjectId;
  let sellerId: Types.ObjectId;
  let adminId: Types.ObjectId;
  let otherUserId: Types.ObjectId;
  let parentOrderId: Types.ObjectId;
  let sellerOrderId: Types.ObjectId;
  let listingId: Types.ObjectId;

  beforeAll(async () => {
    conn = await mongoose.createConnection(testUri!, {
      dbName: 'skinfinity_test',
      serverSelectionTimeoutMS: 5000,
    }).asPromise();

    const m = (name: string, schema: mongoose.Schema, collection: string): mongoose.Model<Record<string, unknown>> =>
      conn.model<Record<string, unknown>>(name, schema, collection);

    const ReturnRequest = m('ReturnRequest', ReturnRequestSchema, COLLECTIONS.RETURNS);
    const Dispute = m('Dispute', DisputeSchema, COLLECTIONS.DISPUTES);
    const SupportTicket = m('SupportTicket', SupportTicketSchema, COLLECTIONS.SUPPORT_TICKETS);
    const SupportMessage = m('SupportMessage', SupportMessageSchema, COLLECTIONS.SUPPORT_MESSAGES);
    const Order = m('Order', OrderSchema, COLLECTIONS.ORDERS);
    const SellerOrder = m('SellerOrder', SellerOrderSchema, COLLECTIONS.SELLER_ORDERS);
    const Refund = m('Refund', RefundSchema, COLLECTIONS.REFUNDS);
    const Inventory = m('Inventory', InventorySchema, COLLECTIONS.INVENTORY);
    const InventoryMovement = m('InventoryMovement', InventoryMovementSchema, COLLECTIONS.INVENTORY_MOVEMENTS);
    const Notification = m('Notification', NotificationSchema, COLLECTIONS.NOTIFICATIONS);
    const AuditLog = m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS);

    service = new ReturnsSupportService(
      new TransactionService(conn),
      ReturnRequest as never,
      Dispute as never,
      SupportTicket as never,
      SupportMessage as never,
      Order as never,
      SellerOrder as never,
      Refund as never,
      Inventory as never,
      InventoryMovement as never,
      Notification as never,
      AuditLog as never,
    );

    buyerId = new Types.ObjectId();
    sellerId = new Types.ObjectId();
    adminId = new Types.ObjectId();
    otherUserId = new Types.ObjectId();
    listingId = new Types.ObjectId();

    const order = await Order.create({
      orderNumber: `P13-${runId.toUpperCase()}`,
      buyerId,
      contactSnapshot: { fullName: 'Buyer P13' },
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
      orderStatus: 'COMPLETED',
    });
    parentOrderId = order._id as Types.ObjectId;

    const so = await SellerOrder.create({
      parentOrderId,
      sellerOrderNumber: `P13-${runId.toUpperCase()}-A`,
      sellerId,
      buyerId,
      itemSnapshots: [{ listingId: listingId.toString(), productTitle: 'Serum P13', quantity: 3 }],
      subtotalPaise: 90000,
      allocatedDiscountPaise: 0,
      shippingPaise: 0,
      taxPaise: 0,
      commissionPaise: 9000,
      commissionBasisPoints: 1000,
      sellerPayablePaise: 81000,
      currency: 'INR',
      orderStatus: 'DELIVERED',
    });
    sellerOrderId = so._id as Types.ObjectId;

    await Inventory.create({
      sellerId,
      listingId,
      availableQuantity: 7,
      reservedQuantity: 0,
    });
  }, 30_000);

  afterAll(async () => {
    if (conn) await conn.close();
  });

  it('prevents over-returning across concurrent return requests (3 units, 2 + 2)', async () => {
    const results = await Promise.allSettled([
      service.createReturnRequest(buyerId.toString(), {
        sellerOrderId: sellerOrderId.toString(),
        itemRef: listingId.toString(),
        quantity: 2,
        reason: 'DAMAGED_PRODUCT',
      }),
      service.createReturnRequest(buyerId.toString(), {
        sellerOrderId: sellerOrderId.toString(),
        itemRef: listingId.toString(),
        quantity: 2,
        reason: 'DEFECTIVE_PRODUCT',
      }),
    ]);

    const ok = results.filter((r) => r.status === 'fulfilled');
    const fail = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(fail).toHaveLength(1);

    // Approve, receive, inspect (1 sellable, 1 damaged) -> availableQuantity 7 + 1 = 8
    const ret = (ok[0] as PromiseFulfilledResult<{ id: string }>).value;
    await service.approveReturn(sellerId.toString(), sellerId.toString(), ret.id);
    await service.markReturnReceived(sellerId.toString(), ret.id);
    await service.inspectReturn(sellerId.toString(), sellerId.toString(), ret.id, {
      receivedQuantity: 2,
      sellableQuantity: 1,
      unsellableQuantity: 1,
      inspectionOutcome: 'DAMAGED',
      notes: '1 sellable, 1 damaged',
    });

    const inv = (await conn.model('Inventory').findOne({ listingId }).lean()) as unknown as {
      availableQuantity: number;
    };
    expect(inv.availableQuantity).toBe(8);

    // Duplicate inspection must fail (cannot restock twice)
    await expect(
      service.inspectReturn(sellerId.toString(), sellerId.toString(), ret.id, {
        receivedQuantity: 2,
        sellableQuantity: 2,
        unsellableQuantity: 0,
        inspectionOutcome: 'SELLABLE',
      }),
    ).rejects.toThrow();
  }, 30_000);

  it('isolates admin internal notes on support tickets and resolves disputes', async () => {
    const ticket = await service.createTicket(buyerId.toString(), 'BUYER', {
      category: 'ORDER',
      subject: 'Damaged box',
      description: 'Outer carton arrived torn',
      orderId: parentOrderId.toString(),
    });

    await service.addTicketMessage(ticket.id, buyerId.toString(), 'Buyer message', false, false);
    await service.addTicketMessage(ticket.id, adminId.toString(), 'SECRET INTERNAL NOTE', true, true);

    const buyerView = await service.getTicketMessages(ticket.id, buyerId.toString(), false);
    expect(buyerView).toHaveLength(1);
    expect(buyerView[0].isInternalNote).toBe(false);

    const adminView = await service.getTicketMessages(ticket.id, adminId.toString(), true);
    expect(adminView).toHaveLength(2);

    // Cross-user isolation
    await expect(service.getTicketMessages(ticket.id, otherUserId.toString(), false)).rejects.toThrow();

    // Dispute creation & admin resolution
    const dispute = await service.createDispute(buyerId.toString(), {
      sellerOrderId: sellerOrderId.toString(),
      category: 'DAMAGED_PRODUCT',
      description: 'Disputing return inspection decision',
    });
    const resolved = await service.resolveDispute(adminId.toString(), dispute.id, 'Refund approved after evidence review');
    expect(resolved.status).toBe('RESOLVED');
  }, 30_000);
});
