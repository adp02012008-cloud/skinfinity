import {
  BadRequestException,
  ConflictException,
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
import type { InventoryMovementDocument } from '../inventory/schemas/inventory-movement.schema';
import type { InventoryDocument } from '../inventory/schemas/inventory.schema';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { SellerOrderDocument } from '../orders/schemas/seller-order.schema';
import type { RefundDocument } from '../payments/schemas/refund.schema';
import type { SupportMessageDocument } from '../support/schemas/support-message.schema';
import type { SupportTicketDocument } from '../support/schemas/support-ticket.schema';
import type {
  CreateDisputeDto,
  CreateReturnDto,
  CreateSupportTicketDto,
  InspectReturnDto,
  SchedulePickupDto,
} from './dto/returns.dto';
import {
  assertValidReturnTransition,
  generateDisputeNumber,
  generateReturnNumber,
  generateTicketNumber,
  validateInspectionQuantities,
  validateReturnQuantity,
} from './returns-rules';
import type { DisputeDocument } from './schemas/dispute.schema';
import type { ReturnRequestDocument } from './schemas/return.schema';

@Injectable()
export class ReturnsSupportService {
  constructor(
    private readonly transactionService: TransactionService,
    @Optional() @InjectModel('ReturnRequest') private readonly returnModel?: Model<ReturnRequestDocument>,
    @Optional() @InjectModel('Dispute') private readonly disputeModel?: Model<DisputeDocument>,
    @Optional() @InjectModel('SupportTicket') private readonly ticketModel?: Model<SupportTicketDocument>,
    @Optional() @InjectModel('SupportMessage') private readonly messageModel?: Model<SupportMessageDocument>,
    @Optional() @InjectModel('Order') private readonly orderModel?: Model<OrderDocument>,
    @Optional() @InjectModel('SellerOrder') private readonly sellerOrderModel?: Model<SellerOrderDocument>,
    @Optional() @InjectModel('Refund') private readonly refundModel?: Model<RefundDocument>,
    @Optional() @InjectModel('Inventory') private readonly inventoryModel?: Model<InventoryDocument>,
    @Optional() @InjectModel('InventoryMovement') private readonly movementModel?: Model<InventoryMovementDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
  ) {}

  private requireDb() {
    if (
      !this.returnModel ||
      !this.disputeModel ||
      !this.ticketModel ||
      !this.messageModel ||
      !this.orderModel ||
      !this.sellerOrderModel ||
      !this.refundModel ||
      !this.inventoryModel ||
      !this.movementModel ||
      !this.notificationModel ||
      !this.auditModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      returnModel: this.returnModel,
      disputeModel: this.disputeModel,
      ticketModel: this.ticketModel,
      messageModel: this.messageModel,
      orderModel: this.orderModel,
      sellerOrderModel: this.sellerOrderModel,
      refundModel: this.refundModel,
      inventoryModel: this.inventoryModel,
      movementModel: this.movementModel,
      notificationModel: this.notificationModel,
      auditModel: this.auditModel,
    };
  }

  private mapReturn(doc: Record<string, unknown>) {
    return {
      id: (doc._id as Types.ObjectId).toString(),
      returnNumber: doc.returnNumber,
      buyerId: (doc.buyerId as Types.ObjectId).toString(),
      sellerId: doc.sellerId ? (doc.sellerId as Types.ObjectId).toString() : undefined,
      parentOrderId: (doc.parentOrderId as Types.ObjectId).toString(),
      sellerOrderId: (doc.sellerOrderId as Types.ObjectId).toString(),
      itemRef: doc.itemRef,
      quantity: doc.quantity,
      approvedQuantity: doc.approvedQuantity,
      receivedQuantity: doc.receivedQuantity ?? 0,
      sellableQuantity: doc.sellableQuantity ?? 0,
      unsellableQuantity: doc.unsellableQuantity ?? 0,
      inspectionOutcome: doc.inspectionOutcome,
      restocked: Boolean(doc.restocked),
      reason: doc.reason,
      description: doc.description,
      status: doc.status,
      pickupScheduledAt: doc.pickupScheduledAt ? (doc.pickupScheduledAt as Date).toISOString() : undefined,
      reverseCourierName: doc.reverseCourierName,
      reverseTrackingNumber: doc.reverseTrackingNumber,
      resolutionDetails: doc.resolutionDetails,
      requestedAt: (doc.requestedAt as Date).toISOString(),
      reviewedAt: doc.reviewedAt ? (doc.reviewedAt as Date).toISOString() : undefined,
      receivedAt: doc.receivedAt ? (doc.receivedAt as Date).toISOString() : undefined,
      inspectedAt: doc.inspectedAt ? (doc.inspectedAt as Date).toISOString() : undefined,
      createdAt: (doc.createdAt as Date).toISOString(),
      updatedAt: (doc.updatedAt as Date).toISOString(),
    };
  }

  // --- Returns Workflow ---

  async createReturnRequest(buyerId: string, dto: CreateReturnDto, requestId?: string) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const soObjId = new Types.ObjectId(dto.sellerOrderId);

    const createdId = await this.transactionService.runInTransaction(async (txSession) => {
      // Touch the shared SellerOrder document inside the transaction to serialize
      // concurrent return requests and prevent MongoDB snapshot-isolation write skew.
      const so = await db.sellerOrderModel
        .findOneAndUpdate(
          { _id: soObjId, buyerId: buyerObjId },
          { $set: { updatedAt: new Date() } },
          { new: true, session: txSession },
        );
      if (!so) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });
      }
      if (so.orderStatus !== 'DELIVERED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Returns can only be requested for delivered orders.',
        });
      }

      const matchedItem = (so.itemSnapshots as Array<{ listingId: string; quantity: number }>).find(
        (i) => i.listingId === dto.itemRef,
      );
      if (!matchedItem) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Selected item does not belong to this seller order.',
        });
      }

      const existingReturns = await db.returnModel
        .find({
          sellerOrderId: so._id,
          itemRef: dto.itemRef,
          status: { $nin: ['REJECTED', 'CANCELLED'] },
        })
        .session(txSession);
      const alreadyQty = existingReturns.reduce((s, r) => s + r.quantity, 0);

      const check = validateReturnQuantity({
        purchasedQuantity: matchedItem.quantity,
        alreadyActiveOrCompletedQuantity: alreadyQty,
        requestedQuantity: dto.quantity,
      });
      if (!check.valid) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: check.reason ?? 'Invalid return quantity.',
        });
      }

      const returnNumber = generateReturnNumber();
      const [ret] = await db.returnModel.create(
        [
          {
            returnNumber,
            buyerId: buyerObjId,
            sellerId: so.sellerId,
            parentOrderId: so.parentOrderId,
            sellerOrderId: so._id,
            itemRef: dto.itemRef,
            quantity: dto.quantity,
            reason: dto.reason,
            description: dto.description,
            status: 'REQUESTED',
            requestedAt: new Date(),
          },
        ],
        { session: txSession },
      );

      await db.auditModel.create(
        [
          {
            actorUserId: buyerObjId,
            actorRole: 'BUYER',
            action: 'RETURN_CREATED',
            resourceType: 'returns',
            resourceId: ret._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { returnNumber, quantity: dto.quantity },
          },
        ],
        { session: txSession },
      );

      return ret._id.toString();
    });

    const doc = await db.returnModel.findById(createdId).lean();
    return this.mapReturn(doc as unknown as Record<string, unknown>);
  }

  async listBuyerReturns(buyerId: string) {
    const db = this.requireDb();
    const docs = await db.returnModel
      .find({ buyerId: new Types.ObjectId(buyerId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return docs.map((d) => this.mapReturn(d as unknown as Record<string, unknown>));
  }

  async getBuyerReturnById(buyerId: string, returnId: string) {
    const db = this.requireDb();
    const doc = await db.returnModel
      .findOne({ _id: new Types.ObjectId(returnId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
    return this.mapReturn(doc as unknown as Record<string, unknown>);
  }

  async listBuyerRefunds(buyerId: string) {
    const db = this.requireDb();
    const orders = await db.orderModel
      .find({ buyerId: new Types.ObjectId(buyerId) })
      .select('_id')
      .lean();
    const orderIds = orders.map((o) => o._id);
    if (orderIds.length === 0) return [];
    const docs = await db.refundModel
      .find({ orderId: { $in: orderIds } })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return docs.map((r) => ({
      id: r._id.toString(),
      orderId: r.orderId.toString(),
      sellerOrderId: r.sellerOrderId?.toString(),
      paymentId: r.paymentId.toString(),
      amountPaise: r.amountPaise,
      currency: r.currency,
      reason: r.reason,
      status: r.status,
      processedAt: r.processedAt?.toISOString(),
      createdAt: (r as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async listSellerReturns(sellerId: string) {
    const db = this.requireDb();
    const docs = await db.returnModel
      .find({ sellerId: new Types.ObjectId(sellerId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return docs.map((d) => this.mapReturn(d as unknown as Record<string, unknown>));
  }

  async approveReturn(sellerId: string, actorUserId: string, returnId: string, requestId?: string) {
    const db = this.requireDb();
    const doc = await db.returnModel.findOne({ _id: new Types.ObjectId(returnId), sellerId: new Types.ObjectId(sellerId) });
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
    if (!assertValidReturnTransition(doc.status, 'APPROVED')) {
      throw new ConflictException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: `Cannot approve return in status ${doc.status}.` });
    }
    doc.status = 'APPROVED';
    doc.approvedQuantity = doc.quantity;
    doc.reviewedAt = new Date();
    await doc.save();

    await db.notificationModel.create({
      recipientUserId: doc.buyerId,
      notificationType: 'RETURN_APPROVED',
      title: `Return ${doc.returnNumber ?? ''} approved`,
      message: 'Your seller approved the return request.',
      resourceType: 'returns',
      resourceId: doc._id,
    });
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(actorUserId),
      actorRole: 'SELLER_OWNER',
      action: 'RETURN_APPROVED',
      resourceType: 'returns',
      resourceId: doc._id.toString(),
      requestId,
      outcome: 'SUCCESS',
    });
    return this.mapReturn(doc.toObject() as unknown as Record<string, unknown>);
  }

  async rejectReturn(sellerId: string, actorUserId: string, returnId: string, reason: string, requestId?: string) {
    const db = this.requireDb();
    const doc = await db.returnModel.findOne({ _id: new Types.ObjectId(returnId), sellerId: new Types.ObjectId(sellerId) });
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
    if (!assertValidReturnTransition(doc.status, 'REJECTED')) {
      throw new ConflictException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: `Cannot reject return in status ${doc.status}.` });
    }
    doc.status = 'REJECTED';
    doc.reviewedAt = new Date();
    doc.resolutionDetails = reason;
    await doc.save();

    await db.auditModel.create({
      actorUserId: new Types.ObjectId(actorUserId),
      actorRole: 'SELLER_OWNER',
      action: 'RETURN_REJECTED',
      resourceType: 'returns',
      resourceId: doc._id.toString(),
      requestId,
      outcome: 'SUCCESS',
      metadata: { reason },
    });
    return this.mapReturn(doc.toObject() as unknown as Record<string, unknown>);
  }

  async schedulePickup(sellerId: string, returnId: string, dto: SchedulePickupDto) {
    const db = this.requireDb();
    const doc = await db.returnModel.findOne({ _id: new Types.ObjectId(returnId), sellerId: new Types.ObjectId(sellerId) });
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
    if (!assertValidReturnTransition(doc.status, 'PICKUP_SCHEDULED')) {
      throw new ConflictException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: `Cannot schedule pickup in status ${doc.status}.` });
    }
    doc.status = 'PICKUP_SCHEDULED';
    doc.pickupScheduledAt = new Date(dto.pickupScheduledAt);
    doc.reverseCourierName = dto.reverseCourierName;
    doc.reverseTrackingNumber = dto.reverseTrackingNumber;
    await doc.save();
    return this.mapReturn(doc.toObject() as unknown as Record<string, unknown>);
  }

  async markReturnReceived(sellerId: string, returnId: string) {
    const db = this.requireDb();
    const doc = await db.returnModel.findOne({ _id: new Types.ObjectId(returnId), sellerId: new Types.ObjectId(sellerId) });
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
    if (!assertValidReturnTransition(doc.status, 'RECEIVED')) {
      throw new ConflictException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: `Cannot mark received in status ${doc.status}.` });
    }
    doc.status = 'RECEIVED';
    doc.receivedAt = new Date();
    await doc.save();
    return this.mapReturn(doc.toObject() as unknown as Record<string, unknown>);
  }

  /**
   * Completes product inspection and restores ONLY sellableQuantity to available stock.
   * Guarded by `restocked: false` inside a MongoDB transaction so duplicate restoration is impossible.
   */
  async inspectReturn(sellerId: string, actorUserId: string, returnId: string, dto: InspectReturnDto, requestId?: string) {
    const db = this.requireDb();
    const actorObjId = new Types.ObjectId(actorUserId);

    const updated = await this.transactionService.runInTransaction(async (txSession) => {
      const doc = await db.returnModel
        .findOne({ _id: new Types.ObjectId(returnId), sellerId: new Types.ObjectId(sellerId) })
        .session(txSession);
      if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Return not found.' });
      if (!assertValidReturnTransition(doc.status, 'INSPECTED')) {
        throw new ConflictException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: `Cannot inspect return in status ${doc.status}.` });
      }

      const check = validateInspectionQuantities({
        approvedQuantity: doc.approvedQuantity ?? doc.quantity,
        receivedQuantity: dto.receivedQuantity,
        sellableQuantity: dto.sellableQuantity,
        unsellableQuantity: dto.unsellableQuantity,
      });
      if (!check.valid) {
        throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: check.reason ?? 'Invalid inspection quantities.' });
      }

      doc.status = 'INSPECTED';
      doc.inspectedAt = new Date();
      doc.receivedQuantity = dto.receivedQuantity;
      doc.sellableQuantity = dto.sellableQuantity;
      doc.unsellableQuantity = dto.unsellableQuantity;
      doc.inspectionOutcome = dto.inspectionOutcome;
      doc.resolutionDetails = dto.notes;

      if (dto.sellableQuantity > 0 && !doc.restocked && Types.ObjectId.isValid(doc.itemRef)) {
        const inv = await db.inventoryModel.findOneAndUpdate(
          { listingId: new Types.ObjectId(doc.itemRef), sellerId: doc.sellerId },
          { $inc: { availableQuantity: dto.sellableQuantity, version: 1 } },
          { new: true, session: txSession },
        );
        if (inv) {
          doc.restocked = true;
          await db.movementModel.create(
            [
              {
                inventoryId: inv._id,
                sellerId: inv.sellerId,
                listingId: inv.listingId,
                movementType: 'RETURN_RESTOCK',
                quantity: dto.sellableQuantity,
                previousQuantity: inv.availableQuantity - dto.sellableQuantity,
                newQuantity: inv.availableQuantity,
                orderId: doc.parentOrderId,
                reason: `Restocked ${dto.sellableQuantity} sellable unit(s) from return ${doc.returnNumber ?? doc._id.toString()}`,
                performedBy: actorObjId,
              },
            ],
            { session: txSession },
          );
        }
      }

      await doc.save({ session: txSession });
      await db.auditModel.create(
        [
          {
            actorUserId: actorObjId,
            actorRole: 'SELLER_OWNER',
            action: 'RETURN_INSPECTED',
            resourceType: 'returns',
            resourceId: doc._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { sellable: dto.sellableQuantity, unsellable: dto.unsellableQuantity, outcome: dto.inspectionOutcome },
          },
        ],
        { session: txSession },
      );

      return doc.toObject();
    });

    return this.mapReturn(updated as unknown as Record<string, unknown>);
  }

  async listAdminReturns() {
    const db = this.requireDb();
    const docs = await db.returnModel.find().sort({ createdAt: -1 }).limit(50).lean();
    return docs.map((d) => this.mapReturn(d as unknown as Record<string, unknown>));
  }

  // --- Support Tickets & Messages (strict internal note isolation) ---

  async createTicket(userId: string, contextRole: 'BUYER' | 'SELLER', dto: CreateSupportTicketDto) {
    const db = this.requireDb();
    const ticket = await db.ticketModel.create({
      ticketNumber: generateTicketNumber(),
      createdByUserId: new Types.ObjectId(userId),
      contextRole,
      orderId: dto.orderId ? new Types.ObjectId(dto.orderId) : undefined,
      category: dto.category,
      subject: dto.subject,
      description: dto.description,
      status: 'OPEN',
    });
    return {
      id: ticket._id.toString(),
      ticketNumber: ticket.ticketNumber,
      createdByUserId: ticket.createdByUserId.toString(),
      contextRole: ticket.contextRole,
      category: ticket.category,
      priority: ticket.priority,
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      createdAt: (ticket as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (ticket as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    };
  }

  async listUserTickets(userId: string, contextRole: 'BUYER' | 'SELLER') {
    const db = this.requireDb();
    const docs = await db.ticketModel
      .find({ createdByUserId: new Types.ObjectId(userId), contextRole })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return docs.map((t) => ({
      id: t._id.toString(),
      ticketNumber: t.ticketNumber,
      createdByUserId: t.createdByUserId.toString(),
      contextRole: t.contextRole,
      category: t.category,
      priority: t.priority,
      subject: t.subject,
      description: t.description,
      status: t.status,
      createdAt: (t as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (t as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    }));
  }

  async getTicketMessages(ticketId: string, actorUserId: string, isAdmin: boolean) {
    const db = this.requireDb();
    const ticket = await db.ticketModel.findById(new Types.ObjectId(ticketId)).lean();
    if (!ticket) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Ticket not found.' });
    if (!isAdmin && ticket.createdByUserId.toString() !== actorUserId) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Ticket not found.' });
    }
    const filter: Record<string, unknown> = { ticketId: ticket._id };
    if (!isAdmin) {
      filter.isInternalNote = false; // Strictly hide admin internal notes from buyers & sellers
    }
    const msgs = await db.messageModel.find(filter).sort({ createdAt: 1 }).lean();
    return msgs.map((m) => ({
      id: m._id.toString(),
      ticketId: m.ticketId.toString(),
      senderId: m.senderId.toString(),
      content: m.content,
      isInternalNote: m.isInternalNote,
      createdAt: (m as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async addTicketMessage(ticketId: string, senderId: string, content: string, isAdmin: boolean, isInternalNote = false) {
    const db = this.requireDb();
    const ticket = await db.ticketModel.findById(new Types.ObjectId(ticketId));
    if (!ticket) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Ticket not found.' });
    if (!isAdmin && ticket.createdByUserId.toString() !== senderId) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Ticket not found.' });
    }
    const msg = await db.messageModel.create({
      ticketId: ticket._id,
      senderId: new Types.ObjectId(senderId),
      content,
      isInternalNote: isAdmin ? isInternalNote : false,
    });
    return {
      id: msg._id.toString(),
      ticketId: msg.ticketId.toString(),
      senderId: msg.senderId.toString(),
      content: msg.content,
      isInternalNote: msg.isInternalNote,
      createdAt: (msg as unknown as { createdAt: Date }).createdAt.toISOString(),
    };
  }

  async listAdminTickets() {
    const db = this.requireDb();
    const docs = await db.ticketModel.find().sort({ createdAt: -1 }).limit(50).lean();
    return docs.map((t) => ({
      id: t._id.toString(),
      ticketNumber: t.ticketNumber,
      createdByUserId: t.createdByUserId.toString(),
      contextRole: t.contextRole,
      category: t.category,
      priority: t.priority,
      subject: t.subject,
      description: t.description,
      assignedAdminId: t.assignedAdminId?.toString(),
      status: t.status,
      createdAt: (t as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (t as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    }));
  }

  async resolveAdminTicket(adminUserId: string, ticketId: string, resolution: string) {
    const db = this.requireDb();
    const ticket = await db.ticketModel.findByIdAndUpdate(
      new Types.ObjectId(ticketId),
      { $set: { status: 'RESOLVED', assignedAdminId: new Types.ObjectId(adminUserId) } },
      { new: true },
    );
    if (!ticket) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Ticket not found.' });
    await db.messageModel.create({
      ticketId: ticket._id,
      senderId: new Types.ObjectId(adminUserId),
      content: `Resolved: ${resolution}`,
      isInternalNote: false,
    });
    return { id: ticket._id.toString(), status: ticket.status };
  }

  // --- Disputes ---

  async createDispute(buyerId: string, dto: CreateDisputeDto) {
    const db = this.requireDb();
    const so = await db.sellerOrderModel.findOne({
      _id: new Types.ObjectId(dto.sellerOrderId),
      buyerId: new Types.ObjectId(buyerId),
    });
    if (!so) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });

    const dispute = await db.disputeModel.create({
      disputeNumber: generateDisputeNumber(),
      buyerId: new Types.ObjectId(buyerId),
      sellerId: so.sellerId,
      sellerOrderId: so._id,
      category: dto.category,
      description: dto.description,
      status: 'OPEN',
    });
    return {
      id: dispute._id.toString(),
      disputeNumber: dispute.disputeNumber,
      buyerId: dispute.buyerId.toString(),
      sellerId: dispute.sellerId.toString(),
      sellerOrderId: dispute.sellerOrderId.toString(),
      category: dispute.category,
      description: dispute.description,
      status: dispute.status,
      createdAt: (dispute as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (dispute as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    };
  }

  async listAdminDisputes() {
    const db = this.requireDb();
    const docs = await db.disputeModel.find().sort({ createdAt: -1 }).limit(50).lean();
    return docs.map((d) => ({
      id: d._id.toString(),
      disputeNumber: d.disputeNumber,
      buyerId: d.buyerId.toString(),
      sellerId: d.sellerId.toString(),
      sellerOrderId: d.sellerOrderId.toString(),
      category: d.category,
      description: d.description,
      status: d.status,
      resolution: d.resolution,
      resolvedAt: d.resolvedAt?.toISOString(),
      createdAt: (d as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (d as unknown as { updatedAt: Date }).updatedAt.toISOString(),
    }));
  }

  async resolveDispute(adminUserId: string, disputeId: string, resolution: string) {
    const db = this.requireDb();
    const dispute = await db.disputeModel.findByIdAndUpdate(
      new Types.ObjectId(disputeId),
      {
        $set: {
          status: 'RESOLVED',
          assignedAdminId: new Types.ObjectId(adminUserId),
          resolution,
          resolvedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!dispute) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Dispute not found.' });
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(adminUserId),
      actorRole: 'ADMIN',
      action: 'DISPUTE_RESOLVED',
      resourceType: 'disputes',
      resourceId: dispute._id.toString(),
      outcome: 'SUCCESS',
      metadata: { resolution },
    });
    return { id: dispute._id.toString(), status: dispute.status, resolution: dispute.resolution };
  }
}
