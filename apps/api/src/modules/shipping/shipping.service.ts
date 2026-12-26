import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import { TransactionService } from '../../database/transaction.service';
import type { AuditLogDocument } from '../audit/schemas/audit-log.schema';
import { deriveParentOrderStatus } from '../commerce/commerce-rules';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import type { OrderStatusHistoryDocument } from '../orders/schemas/order-status-history.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { SellerOrderDocument } from '../orders/schemas/seller-order.schema';
import type { FileAssetDocument } from '../storage/schemas/file-asset.schema';
import type {
  AdminDeliveryReviewDto,
  CreateShipmentDto,
  ReportDeliveryFailureDto,
  TrackingEventDto,
} from './dto/shipping.dto';
import type { ShipmentEventDocument } from './schemas/shipment-event.schema';
import type { ShipmentDocument } from './schemas/shipment.schema';
import {
  assertValidShipmentTransition,
  generateShipmentNumber,
  isSafeTrackingUrl,
  validateShipmentAllocation,
} from './shipping-rules';

@Injectable()
export class ShippingService {
  constructor(
    private readonly transactionService: TransactionService,
    @Optional() @InjectModel('Shipment') private readonly shipmentModel?: Model<ShipmentDocument>,
    @Optional() @InjectModel('ShipmentEvent') private readonly eventModel?: Model<ShipmentEventDocument>,
    @Optional() @InjectModel('Order') private readonly orderModel?: Model<OrderDocument>,
    @Optional() @InjectModel('SellerOrder') private readonly sellerOrderModel?: Model<SellerOrderDocument>,
    @Optional() @InjectModel('OrderStatusHistory') private readonly orderHistoryModel?: Model<OrderStatusHistoryDocument>,
    @Optional() @InjectModel('FileAsset') private readonly fileAssetModel?: Model<FileAssetDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
  ) {}

  private requireDb() {
    if (
      !this.shipmentModel ||
      !this.eventModel ||
      !this.orderModel ||
      !this.sellerOrderModel ||
      !this.orderHistoryModel ||
      !this.fileAssetModel ||
      !this.notificationModel ||
      !this.auditModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      shipmentModel: this.shipmentModel,
      eventModel: this.eventModel,
      orderModel: this.orderModel,
      sellerOrderModel: this.sellerOrderModel,
      orderHistoryModel: this.orderHistoryModel,
      fileAssetModel: this.fileAssetModel,
      notificationModel: this.notificationModel,
      auditModel: this.auditModel,
    };
  }

  private mapShipment(doc: Record<string, unknown>, events: Array<Record<string, unknown>> = []) {
    return {
      id: (doc._id as Types.ObjectId).toString(),
      shipmentNumber: doc.shipmentNumber,
      sellerOrderId: (doc.sellerOrderId as Types.ObjectId).toString(),
      parentOrderId: doc.parentOrderId ? (doc.parentOrderId as Types.ObjectId).toString() : undefined,
      sellerId: (doc.sellerId as Types.ObjectId).toString(),
      buyerId: doc.buyerId ? (doc.buyerId as Types.ObjectId).toString() : undefined,
      items: doc.items ?? [],
      shippingMethod: doc.shippingMethod,
      courierName: doc.courierName,
      trackingNumber: doc.trackingNumber,
      trackingUrl: doc.trackingUrl,
      status: doc.status,
      deliveryConfirmationStatus: doc.deliveryConfirmationStatus,
      dispatchedAt: doc.dispatchedAt ? (doc.dispatchedAt as Date).toISOString() : undefined,
      estimatedDeliveryAt: doc.estimatedDeliveryAt ? (doc.estimatedDeliveryAt as Date).toISOString() : undefined,
      deliveredAt: doc.deliveredAt ? (doc.deliveredAt as Date).toISOString() : undefined,
      deliveryConfirmedAt: doc.deliveryConfirmedAt ? (doc.deliveryConfirmedAt as Date).toISOString() : undefined,
      failureReason: doc.failureReason,
      attemptCount: doc.attemptCount ?? 0,
      rtoStatus: doc.rtoStatus ?? 'NONE',
      issueDescription: doc.issueDescription,
      deliveryProofAssetId: doc.deliveryProofAssetId ? (doc.deliveryProofAssetId as Types.ObjectId).toString() : undefined,
      createdAt: (doc.createdAt as Date).toISOString(),
      updatedAt: (doc.updatedAt as Date).toISOString(),
      events: events.map((e) => ({
        id: (e._id as Types.ObjectId).toString(),
        shipmentId: (e.shipmentId as Types.ObjectId).toString(),
        status: e.status,
        description: e.description,
        source: e.source ?? 'SELLER_REPORTED',
        eventAt: (e.eventAt as Date).toISOString(),
        createdAt: (e.createdAt as Date).toISOString(),
      })),
    };
  }

  async createShipment(
    sellerId: string,
    actorUserId: string,
    sellerOrderId: string,
    dto: CreateShipmentDto,
    requestId?: string,
  ) {
    const db = this.requireDb();
    if (!isSafeTrackingUrl(dto.trackingUrl)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Tracking URL must use HTTPS (no javascript:, data:, or file: URLs).',
      });
    }

    const sellerObjId = new Types.ObjectId(sellerId);
    const actorObjId = new Types.ObjectId(actorUserId);
    const soObjId = new Types.ObjectId(sellerOrderId);

    const shipmentId = await this.transactionService.runInTransaction(async (txSession) => {
      const so = await db.sellerOrderModel
        .findOne({ _id: soObjId, sellerId: sellerObjId })
        .session(txSession);
      if (!so) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });
      }
      if (['PENDING_PAYMENT', 'CANCELLED'].includes(so.orderStatus)) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: `Cannot create shipment for order in status ${so.orderStatus}.`,
        });
      }

      const parent = await db.orderModel.findById(so.parentOrderId).session(txSession);
      if (!parent || parent.paymentStatus !== 'CAPTURED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Unpaid orders cannot be shipped.',
        });
      }

      const purchasedByListing = new Map<string, number>();
      const titleByListing = new Map<string, string>();
      for (const snap of so.itemSnapshots as Array<{ listingId: string; productTitle: string; quantity: number }>) {
        purchasedByListing.set(snap.listingId, (purchasedByListing.get(snap.listingId) ?? 0) + snap.quantity);
        titleByListing.set(snap.listingId, snap.productTitle);
      }

      const existingShipments = await db.shipmentModel
        .find({ sellerOrderId: so._id, status: { $ne: 'CANCELLED' } })
        .session(txSession);
      const alreadyAllocated = new Map<string, number>();
      for (const shp of existingShipments) {
        for (const item of shp.items ?? []) {
          alreadyAllocated.set(item.listingId, (alreadyAllocated.get(item.listingId) ?? 0) + item.quantity);
        }
      }

      const check = validateShipmentAllocation({
        purchasedByListing,
        alreadyAllocatedByListing: alreadyAllocated,
        requestedItems: dto.items,
      });
      if (!check.valid) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: check.reason ?? 'Invalid shipment quantity allocation.',
        });
      }

      const shipmentNumber = generateShipmentNumber();
      const [shipment] = await db.shipmentModel.create(
        [
          {
            shipmentNumber,
            sellerOrderId: so._id,
            parentOrderId: parent._id,
            sellerId: sellerObjId,
            buyerId: parent.buyerId,
            items: dto.items.map((i) => ({
              listingId: i.listingId,
              productTitle: titleByListing.get(i.listingId) ?? 'Product',
              quantity: i.quantity,
            })),
            shippingMethod: dto.shippingMethod,
            courierName: dto.courierName?.trim() || undefined,
            trackingNumber: dto.trackingNumber?.trim() || undefined,
            trackingUrl: dto.trackingUrl?.trim() || undefined,
            estimatedDeliveryAt: dto.estimatedDeliveryAt ? new Date(dto.estimatedDeliveryAt) : undefined,
            status: 'PACKING',
            deliveryConfirmationStatus: 'UNCONFIRMED',
            attemptCount: 0,
            rtoStatus: 'NONE',
          },
        ],
        { session: txSession },
      );

      await db.eventModel.create(
        [
          {
            shipmentId: shipment._id,
            status: 'PACKING',
            description: `Shipment ${shipmentNumber} created and packing started.`,
            source: 'SELLER_REPORTED',
            updatedBy: actorObjId,
            eventAt: new Date(),
          },
        ],
        { session: txSession },
      );

      if (['CONFIRMED', 'ACCEPTED'].includes(so.orderStatus)) {
        so.orderStatus = 'PACKING';
        await so.save({ session: txSession });
      }

      await db.notificationModel.create(
        [
          {
            recipientUserId: parent.buyerId,
            notificationType: 'SHIPMENT_CREATED',
            title: `Preparing shipment ${shipmentNumber}`,
            message: `Your seller has started packing items for order ${parent.orderNumber}.`,
            resourceType: 'shipments',
            resourceId: shipment._id,
          },
        ],
        { session: txSession },
      );

      await db.auditModel.create(
        [
          {
            actorUserId: actorObjId,
            actorRole: 'SELLER_OWNER',
            action: 'SHIPMENT_CREATED',
            resourceType: 'shipments',
            resourceId: shipment._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { shipmentNumber, sellerOrderId },
          },
        ],
        { session: txSession },
      );

      return shipment._id.toString();
    });

    return this.getSellerShipmentById(sellerId, shipmentId);
  }

  private async transitionSellerShipment(
    sellerId: string,
    actorUserId: string,
    shipmentId: string,
    nextStatus: 'READY_TO_SHIP' | 'SHIPPED' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'RETURNED',
    description: string,
    extra: Partial<Record<'failureReason' | 'dispatchedAt' | 'deliveredAt' | 'deliveryConfirmationStatus' | 'rtoStatus', unknown>> = {},
    requestId?: string,
  ) {
    const db = this.requireDb();
    const actorObjId = new Types.ObjectId(actorUserId);

    await this.transactionService.runInTransaction(async (txSession) => {
      const shipment = await db.shipmentModel
        .findOne({ _id: new Types.ObjectId(shipmentId), sellerId: new Types.ObjectId(sellerId) })
        .session(txSession);
      if (!shipment) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
      }
      if (!assertValidShipmentTransition(shipment.status, nextStatus)) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: `Cannot transition shipment from ${shipment.status} to ${nextStatus}.`,
        });
      }

      shipment.status = nextStatus;
      if (extra.dispatchedAt) shipment.dispatchedAt = extra.dispatchedAt as Date;
      if (extra.deliveredAt) shipment.deliveredAt = extra.deliveredAt as Date;
      if (extra.failureReason) shipment.failureReason = extra.failureReason as string;
      if (extra.deliveryConfirmationStatus) shipment.deliveryConfirmationStatus = extra.deliveryConfirmationStatus as string;
      if (extra.rtoStatus) shipment.rtoStatus = extra.rtoStatus as string;
      if (nextStatus === 'FAILED') shipment.attemptCount = (shipment.attemptCount ?? 0) + 1;
      await shipment.save({ session: txSession });

      await db.eventModel.create(
        [
          {
            shipmentId: shipment._id,
            status: nextStatus,
            description,
            source: 'SELLER_REPORTED',
            updatedBy: actorObjId,
            eventAt: new Date(),
          },
        ],
        { session: txSession },
      );

      if (nextStatus === 'SHIPPED' || nextStatus === 'READY_TO_SHIP') {
        const so = await db.sellerOrderModel.findById(shipment.sellerOrderId).session(txSession);
        if (so && !['DELIVERED', 'CANCELLED'].includes(so.orderStatus)) {
          so.orderStatus = nextStatus;
          await so.save({ session: txSession });
        }
      }

      if (shipment.buyerId) {
        await db.notificationModel.create(
          [
            {
              recipientUserId: shipment.buyerId,
              notificationType: `SHIPMENT_${nextStatus}`,
              title: `Shipment ${shipment.shipmentNumber ?? ''} ${nextStatus.replace(/_/g, ' ').toLowerCase()}`,
              message: description,
              resourceType: 'shipments',
              resourceId: shipment._id,
            },
          ],
          { session: txSession },
        );
      }

      await db.auditModel.create(
        [
          {
            actorUserId: actorObjId,
            actorRole: 'SELLER_OWNER',
            action: `SHIPMENT_${nextStatus}`,
            resourceType: 'shipments',
            resourceId: shipment._id.toString(),
            requestId,
            outcome: 'SUCCESS',
          },
        ],
        { session: txSession },
      );
    });

    return this.getSellerShipmentById(sellerId, shipmentId);
  }

  markReadyToShip(sellerId: string, actorUserId: string, shipmentId: string, requestId?: string) {
    return this.transitionSellerShipment(sellerId, actorUserId, shipmentId, 'READY_TO_SHIP', 'Shipment packed and ready to dispatch.', {}, requestId);
  }

  dispatchShipment(sellerId: string, actorUserId: string, shipmentId: string, requestId?: string) {
    return this.transitionSellerShipment(sellerId, actorUserId, shipmentId, 'SHIPPED', 'Seller dispatched shipment.', { dispatchedAt: new Date() }, requestId);
  }

  addTrackingEvent(sellerId: string, actorUserId: string, shipmentId: string, dto: TrackingEventDto, requestId?: string) {
    return this.transitionSellerShipment(sellerId, actorUserId, shipmentId, dto.status, dto.description, {}, requestId);
  }

  reportDelivered(sellerId: string, actorUserId: string, shipmentId: string, requestId?: string) {
    // Seller-reported delivery sets SELLER_MARKED only — does NOT release settlement!
    return this.transitionSellerShipment(
      sellerId,
      actorUserId,
      shipmentId,
      'DELIVERED',
      'Seller reported shipment delivered. Awaiting buyer confirmation.',
      { deliveredAt: new Date(), deliveryConfirmationStatus: 'SELLER_MARKED' },
      requestId,
    );
  }

  reportFailure(sellerId: string, actorUserId: string, shipmentId: string, dto: ReportDeliveryFailureDto, requestId?: string) {
    return this.transitionSellerShipment(
      sellerId,
      actorUserId,
      shipmentId,
      'FAILED',
      `Delivery attempt failed (${dto.reason})${dto.notes ? `: ${dto.notes}` : ''}`,
      { failureReason: dto.reason },
      requestId,
    );
  }

  scheduleReattempt(sellerId: string, actorUserId: string, shipmentId: string, requestId?: string) {
    return this.transitionSellerShipment(
      sellerId,
      actorUserId,
      shipmentId,
      'OUT_FOR_DELIVERY',
      'Seller scheduled a delivery reattempt.',
      {},
      requestId,
    );
  }

  initiateRto(sellerId: string, actorUserId: string, shipmentId: string, requestId?: string) {
    return this.transitionSellerShipment(
      sellerId,
      actorUserId,
      shipmentId,
      'RETURNED',
      'Return to origin initiated by seller.',
      { rtoStatus: 'INITIATED' },
      requestId,
    );
  }

  async attachDeliveryProof(sellerId: string, shipmentId: string, fileAssetId: string) {
    const db = this.requireDb();
    const asset = await db.fileAssetModel
      .findOne({ _id: new Types.ObjectId(fileAssetId), ownerSellerId: new Types.ObjectId(sellerId) })
      .lean();
    if (!asset) {
      throw new ForbiddenException({
        code: ERROR_CODES.FILE_ACCESS_DENIED,
        message: 'File asset not found or does not belong to this seller.',
      });
    }
    const updated = await db.shipmentModel.findOneAndUpdate(
      { _id: new Types.ObjectId(shipmentId), sellerId: new Types.ObjectId(sellerId) },
      { $set: { deliveryProofAssetId: asset._id } },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
    }
    return this.getSellerShipmentById(sellerId, shipmentId);
  }

  async listSellerShipments(sellerId: string, page = 1, limit = 20, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = { sellerId: new Types.ObjectId(sellerId) };
    if (status) filter.status = status;
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.shipmentModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.shipmentModel.countDocuments(filter),
    ]);
    return {
      items: docs.map((d) => this.mapShipment(d as unknown as Record<string, unknown>)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getSellerShipmentById(sellerId: string, shipmentId: string) {
    const db = this.requireDb();
    const doc = await db.shipmentModel
      .findOne({ _id: new Types.ObjectId(shipmentId), sellerId: new Types.ObjectId(sellerId) })
      .lean();
    if (!doc) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
    }
    const events = await db.eventModel.find({ shipmentId: doc._id }).sort({ eventAt: 1 }).lean();
    return this.mapShipment(
      doc as unknown as Record<string, unknown>,
      events as unknown as Array<Record<string, unknown>>,
    );
  }

  // --- Buyer Tracking & Independent Receipt Confirmation ---

  async listBuyerOrderShipments(buyerId: string, orderId: string) {
    const db = this.requireDb();
    const order = await db.orderModel
      .findOne({ _id: new Types.ObjectId(orderId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!order) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    const docs = await db.shipmentModel.find({ parentOrderId: order._id }).sort({ createdAt: 1 }).lean();
    const ids = docs.map((d) => d._id);
    const events = ids.length ? await db.eventModel.find({ shipmentId: { $in: ids } }).sort({ eventAt: 1 }).lean() : [];
    return docs.map((d) =>
      this.mapShipment(
        d as unknown as Record<string, unknown>,
        events.filter((e) => e.shipmentId.toString() === d._id.toString()) as unknown as Array<Record<string, unknown>>,
      ),
    );
  }

  async confirmDeliveryByBuyer(buyerId: string, orderId: string, shipmentId: string, requestId?: string) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const orderObjId = new Types.ObjectId(orderId);
    const shpObjId = new Types.ObjectId(shipmentId);

    await this.transactionService.runInTransaction(async (txSession) => {
      const shipment = await db.shipmentModel
        .findOne({ _id: shpObjId, parentOrderId: orderObjId, buyerId: buyerObjId })
        .session(txSession);
      if (!shipment) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
      }
      if (shipment.deliveryConfirmationStatus === 'BUYER_CONFIRMED') return; // Idempotent
      if (shipment.status !== 'DELIVERED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Shipment must be reported delivered before buyer confirmation.',
        });
      }

      shipment.deliveryConfirmationStatus = 'BUYER_CONFIRMED';
      shipment.deliveryConfirmedAt = new Date();
      await shipment.save({ session: txSession });

      await db.eventModel.create(
        [
          {
            shipmentId: shipment._id,
            status: 'DELIVERED',
            description: 'Buyer independently confirmed receipt of shipment.',
            source: 'BUYER_CONFIRMED',
            updatedBy: buyerObjId,
            eventAt: new Date(),
          },
        ],
        { session: txSession },
      );

      // Mark SellerOrder DELIVERED only when ALL purchased items are buyer-confirmed
      const so = await db.sellerOrderModel.findById(shipment.sellerOrderId).session(txSession);
      if (so) {
        const allShipments = await db.shipmentModel.find({ sellerOrderId: so._id, status: { $ne: 'CANCELLED' } }).session(txSession);
        const purchasedTotal = (so.itemSnapshots as Array<{ quantity: number }>).reduce((s, i) => s + i.quantity, 0);
        const confirmedTotal = allShipments
          .filter((s) => s.deliveryConfirmationStatus === 'BUYER_CONFIRMED' || s.deliveryConfirmationStatus === 'ADMIN_VERIFIED')
          .reduce((sum, s) => sum + (s.items ?? []).reduce((a, i) => a + i.quantity, 0), 0);

        if (confirmedTotal >= purchasedTotal) {
          so.orderStatus = 'DELIVERED';
          await so.save({ session: txSession });

          const siblings = await db.sellerOrderModel.find({ parentOrderId: orderObjId }).session(txSession);
          const nextParentStatus = deriveParentOrderStatus(siblings.map((s) => s.orderStatus));
          await db.orderModel.updateOne({ _id: orderObjId }, { $set: { orderStatus: nextParentStatus } }, { session: txSession });
        }
      }

      await db.auditModel.create(
        [
          {
            actorUserId: buyerObjId,
            actorRole: 'BUYER',
            action: 'DELIVERY_CONFIRMED',
            resourceType: 'shipments',
            resourceId: shipment._id.toString(),
            requestId,
            outcome: 'SUCCESS',
          },
        ],
        { session: txSession },
      );
    });

    const list = await this.listBuyerOrderShipments(buyerId, orderId);
    return list.find((s) => s.id === shipmentId);
  }

  async reportIssueByBuyer(buyerId: string, orderId: string, shipmentId: string, description: string, requestId?: string) {
    const db = this.requireDb();
    const shipment = await db.shipmentModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(shipmentId),
        parentOrderId: new Types.ObjectId(orderId),
        buyerId: new Types.ObjectId(buyerId),
      },
      { $set: { deliveryConfirmationStatus: 'DISPUTED', issueDescription: description } },
      { new: true },
    );
    if (!shipment) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
    }
    await db.eventModel.create({
      shipmentId: shipment._id,
      status: shipment.status,
      description: `Buyer reported delivery issue: ${description}`,
      source: 'BUYER_CONFIRMED',
      updatedBy: new Types.ObjectId(buyerId),
      eventAt: new Date(),
    });
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(buyerId),
      actorRole: 'BUYER',
      action: 'DELIVERY_ISSUE_REPORTED',
      resourceType: 'shipments',
      resourceId: shipment._id.toString(),
      requestId,
      outcome: 'SUCCESS',
    });
    return this.mapShipment(shipment.toObject() as unknown as Record<string, unknown>);
  }

  // --- Admin Delivery Monitoring ---

  async getAdminDeliveryDashboard() {
    const db = this.requireDb();
    const docs = await db.shipmentModel.find().select('status deliveryConfirmationStatus rtoStatus').lean();
    return {
      totalShipments: docs.length,
      awaitingDispatch: docs.filter((d) => ['PENDING', 'PACKING', 'READY_TO_SHIP'].includes(d.status)).length,
      inTransit: docs.filter((d) => ['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(d.status)).length,
      sellerReportedDelivered: docs.filter((d) => d.status === 'DELIVERED' && d.deliveryConfirmationStatus === 'SELLER_MARKED').length,
      buyerConfirmedDelivered: docs.filter((d) => d.deliveryConfirmationStatus === 'BUYER_CONFIRMED' || d.deliveryConfirmationStatus === 'ADMIN_VERIFIED').length,
      failedDeliveries: docs.filter((d) => d.status === 'FAILED').length,
      disputedDeliveries: docs.filter((d) => d.deliveryConfirmationStatus === 'DISPUTED').length,
      returnToOrigin: docs.filter((d) => d.status === 'RETURNED').length,
    };
  }

  async listAdminShipments(page = 1, limit = 30, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.shipmentModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.shipmentModel.countDocuments(filter),
    ]);
    return {
      items: docs.map((d) => this.mapShipment(d as unknown as Record<string, unknown>)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async adminReviewDelivery(adminUserId: string, shipmentId: string, dto: AdminDeliveryReviewDto, requestId?: string) {
    const db = this.requireDb();
    const shipment = await db.shipmentModel.findByIdAndUpdate(
      new Types.ObjectId(shipmentId),
      {
        $set: {
          deliveryConfirmationStatus: dto.decision,
          ...(dto.decision === 'ADMIN_VERIFIED' ? { deliveryConfirmedAt: new Date() } : {}),
        },
      },
      { new: true },
    );
    if (!shipment) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Shipment not found.' });
    }
    await db.eventModel.create({
      shipmentId: shipment._id,
      status: shipment.status,
      description: `Admin review (${dto.decision}): ${dto.reason}`,
      source: 'ADMIN_VERIFIED',
      updatedBy: new Types.ObjectId(adminUserId),
      eventAt: new Date(),
    });
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(adminUserId),
      actorRole: 'ADMIN',
      action: 'DELIVERY_REVIEW_COMPLETED',
      resourceType: 'shipments',
      resourceId: shipment._id.toString(),
      requestId,
      outcome: 'SUCCESS',
      metadata: { decision: dto.decision, reason: dto.reason },
    });
    return this.mapShipment(shipment.toObject() as unknown as Record<string, unknown>);
  }
}
