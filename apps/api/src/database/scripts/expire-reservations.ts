import '../../config/load-env';
import mongoose from 'mongoose';
import { COLLECTIONS } from '../database.constants';
import { InventorySchema } from '../../modules/inventory/schemas/inventory.schema';
import { InventoryMovementSchema } from '../../modules/inventory/schemas/inventory-movement.schema';
import { InventoryReservationSchema } from '../../modules/inventory/schemas/inventory-reservation.schema';
import { OrderSchema } from '../../modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../../modules/orders/schemas/seller-order.schema';
import { OrderStatusHistorySchema } from '../../modules/orders/schemas/order-status-history.schema';
import { PaymentSchema } from '../../modules/payments/schemas/payment.schema';
import { CouponRedemptionSchema } from '../../modules/promotions/schemas/coupon-redemption.schema';

async function run(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';
  const batchSize = Math.max(1, Number(process.env.INVENTORY_EXPIRY_BATCH_SIZE) || 50);

  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env.');
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  try {
    const Reservation = mongoose.model('InventoryReservation', InventoryReservationSchema, COLLECTIONS.INVENTORY_RESERVATIONS);
    const Inventory = mongoose.model('Inventory', InventorySchema, COLLECTIONS.INVENTORY);
    const Movement = mongoose.model('InventoryMovement', InventoryMovementSchema, COLLECTIONS.INVENTORY_MOVEMENTS);
    const Order = mongoose.model('Order', OrderSchema, COLLECTIONS.ORDERS);
    const SellerOrder = mongoose.model('SellerOrder', SellerOrderSchema, COLLECTIONS.SELLER_ORDERS);
    const History = mongoose.model('OrderStatusHistory', OrderStatusHistorySchema, COLLECTIONS.ORDER_STATUS_HISTORY);
    const Payment = mongoose.model('Payment', PaymentSchema, COLLECTIONS.PAYMENTS);
    const CouponRedemption = mongoose.model('CouponRedemption', CouponRedemptionSchema, COLLECTIONS.COUPON_REDEMPTIONS);

    const overdue = await Reservation.find({ status: 'ACTIVE', expiresAt: { $lte: new Date() } })
      .sort({ expiresAt: 1 })
      .limit(batchSize)
      .lean();

    let released = 0;
    const affectedOrderIds = new Set<string>();

    for (const res of overdue) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const order = res.orderId ? await Order.findById(res.orderId).session(session) : null;
          if (order && order.paymentStatus === 'CAPTURED') return;

          const transitioned = await Reservation.findOneAndUpdate(
            { _id: res._id, status: 'ACTIVE' },
            { $set: { status: 'EXPIRED', releasedAt: new Date() } },
            { new: true, session },
          );
          if (!transitioned) return;

          const inv = await Inventory.findOneAndUpdate(
            { listingId: res.listingId, reservedQuantity: { $gte: res.reservedQuantity } },
            { $inc: { availableQuantity: res.reservedQuantity, reservedQuantity: -res.reservedQuantity, version: 1 } },
            { new: true, session },
          );
          if (inv) {
            await Movement.create(
              [
                {
                  inventoryId: inv._id,
                  sellerId: inv.sellerId,
                  listingId: inv.listingId,
                  movementType: 'RESERVATION_RELEASE',
                  quantity: res.reservedQuantity,
                  previousQuantity: inv.availableQuantity - res.reservedQuantity,
                  newQuantity: inv.availableQuantity,
                  orderId: res.orderId,
                  reservationId: res._id,
                  reason: 'Expired reservation released by CLI cleanup',
                },
              ],
              { session },
            );
          }
          released += 1;
          if (res.orderId) affectedOrderIds.add(res.orderId.toString());
        });
      } finally {
        await session.endSession();
      }
    }

    for (const oid of affectedOrderIds) {
      const orderId = new mongoose.Types.ObjectId(oid);
      const stillActive = await Reservation.countDocuments({ orderId, status: 'ACTIVE' });
      if (stillActive === 0) {
        const updated = await Order.findOneAndUpdate(
          { _id: orderId, orderStatus: 'PENDING_PAYMENT', paymentStatus: { $ne: 'CAPTURED' } },
          { $set: { orderStatus: 'CANCELLED', cancellationReason: 'Reservation expired', cancelledAt: new Date() } },
        );
        if (updated) {
          await SellerOrder.updateMany(
            { parentOrderId: orderId, orderStatus: 'PENDING_PAYMENT' },
            { $set: { orderStatus: 'CANCELLED', cancellationReason: 'Reservation expired', cancelledAt: new Date() } },
          );
          await Payment.updateMany({ parentOrderId: orderId, status: 'PENDING' }, { $set: { status: 'CANCELLED' } });
          await CouponRedemption.updateMany({ orderId, status: 'RESERVED' }, { $set: { status: 'REVERSED' } });
          await History.create({
            entityType: 'ORDER',
            entityId: orderId,
            previousStatus: 'PENDING_PAYMENT',
            newStatus: 'CANCELLED',
            reason: 'Reservation expired',
          });
        }
      }
    }

    console.log(`Reservation expiry complete: scanned=${overdue.length}, released=${released}, cancelledOrders=${affectedOrderIds.size}`);
  } finally {
    await mongoose.disconnect();
  }
}

void run();
