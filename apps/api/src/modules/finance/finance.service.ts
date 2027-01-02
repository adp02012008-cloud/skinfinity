import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import type { AppEnv } from '../../config/env.validation';
import { TransactionService } from '../../database/transaction.service';
import { assertBalancedLedgerEntries } from '../../database/utils/money.util';
import type { AuditLogDocument } from '../audit/schemas/audit-log.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { SellerOrderDocument } from '../orders/schemas/seller-order.schema';
import type { PaymentDocument } from '../payments/schemas/payment.schema';
import type { RefundDocument } from '../payments/schemas/refund.schema';
import type { WebhookEventDocument } from '../payments/schemas/webhook-event.schema';
import type { CommissionRuleDocument } from './schemas/commission-rule.schema';
import type { FinancialAccountDocument } from './schemas/financial-account.schema';
import type { LedgerEntryDocument } from './schemas/ledger-entry.schema';
import type { LedgerTransactionDocument } from './schemas/ledger-transaction.schema';
import type { SettlementItemDocument } from './schemas/settlement-item.schema';
import type { SettlementDocument } from './schemas/settlement.schema';
import {
  buildOrderCaptureLedgerEntries,
  buildRefundLedgerEntries,
  buildSettlementPayoutLedgerEntries,
  calculateCommissionPaise,
  generateFinanceRef,
  resolveCommissionRule,
  type BalancedEntrySpec,
  type CommissionRuleCandidate,
} from './finance-rules';
import { RazorpayPaymentProvider } from './providers/razorpay-payment.provider';
import type { CreateRefundDto, CreateSettlementDto, VerifyPaymentDto } from './dto/finance.dto';

@Injectable()
export class FinanceService {
  constructor(
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly transactionService: TransactionService,
    private readonly razorpayProvider: RazorpayPaymentProvider,
    @Optional() @InjectModel('Order') private readonly orderModel?: Model<OrderDocument>,
    @Optional() @InjectModel('SellerOrder') private readonly sellerOrderModel?: Model<SellerOrderDocument>,
    @Optional() @InjectModel('Payment') private readonly paymentModel?: Model<PaymentDocument>,
    @Optional() @InjectModel('Refund') private readonly refundModel?: Model<RefundDocument>,
    @Optional() @InjectModel('WebhookEvent') private readonly webhookEventModel?: Model<WebhookEventDocument>,
    @Optional() @InjectModel('CommissionRule') private readonly commissionRuleModel?: Model<CommissionRuleDocument>,
    @Optional() @InjectModel('FinancialAccount') private readonly accountModel?: Model<FinancialAccountDocument>,
    @Optional() @InjectModel('LedgerTransaction') private readonly ledgerTxModel?: Model<LedgerTransactionDocument>,
    @Optional() @InjectModel('LedgerEntry') private readonly ledgerEntryModel?: Model<LedgerEntryDocument>,
    @Optional() @InjectModel('Settlement') private readonly settlementModel?: Model<SettlementDocument>,
    @Optional() @InjectModel('SettlementItem') private readonly settlementItemModel?: Model<SettlementItemDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
  ) {}

  private requireDb() {
    if (
      !this.orderModel ||
      !this.sellerOrderModel ||
      !this.paymentModel ||
      !this.refundModel ||
      !this.webhookEventModel ||
      !this.commissionRuleModel ||
      !this.accountModel ||
      !this.ledgerTxModel ||
      !this.ledgerEntryModel ||
      !this.settlementModel ||
      !this.settlementItemModel ||
      !this.auditModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      orderModel: this.orderModel,
      sellerOrderModel: this.sellerOrderModel,
      paymentModel: this.paymentModel,
      refundModel: this.refundModel,
      webhookEventModel: this.webhookEventModel,
      commissionRuleModel: this.commissionRuleModel,
      accountModel: this.accountModel,
      ledgerTxModel: this.ledgerTxModel,
      ledgerEntryModel: this.ledgerEntryModel,
      settlementModel: this.settlementModel,
      settlementItemModel: this.settlementItemModel,
      auditModel: this.auditModel,
    };
  }

  private async ensureAccount(
    accountCode: string,
    defaults: {
      name: string;
      accountType: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
      ownerType: 'PLATFORM' | 'SELLER' | 'BUYER_CLEARING' | 'GATEWAY';
      ownerId: Types.ObjectId | null;
      currency: string;
    },
    txSession: ClientSession,
  ): Promise<FinancialAccountDocument> {
    const db = this.requireDb();
    const existing = await db.accountModel.findOne({ accountCode }).session(txSession);
    if (existing) return existing;

    const [created] = await db.accountModel.create(
      [
        {
          accountCode,
          name: defaults.name,
          accountType: defaults.accountType,
          ownerType: defaults.ownerType,
          ownerId: defaults.ownerId,
          currency: defaults.currency.toUpperCase(),
          isActive: true,
        },
      ],
      { session: txSession },
    );
    return created;
  }

  async postBalancedTransaction(
    params: {
      transactionType: 'ORDER_CAPTURE' | 'COMMISSION' | 'REFUND' | 'SETTLEMENT_PAYOUT' | 'REVERSAL' | 'ADJUSTMENT';
      currency: string;
      idempotencyKey: string;
      description: string;
      entries: BalancedEntrySpec[];
      orderId?: Types.ObjectId;
      sellerOrderId?: Types.ObjectId;
      paymentId?: Types.ObjectId;
      refundId?: Types.ObjectId;
      settlementId?: Types.ObjectId;
      reversalOfTransactionId?: Types.ObjectId;
    },
    txSession: ClientSession,
  ): Promise<LedgerTransactionDocument> {
    const db = this.requireDb();
    assertBalancedLedgerEntries(params.entries);

    const existing = await db.ledgerTxModel
      .findOne({ idempotencyKey: params.idempotencyKey })
      .session(txSession);
    if (existing) return existing;

    const [tx] = await db.ledgerTxModel.create(
      [
        {
          transactionRef: generateFinanceRef('LTX'),
          transactionType: params.transactionType,
          currency: params.currency.toUpperCase(),
          idempotencyKey: params.idempotencyKey,
          description: params.description,
          orderId: params.orderId,
          sellerOrderId: params.sellerOrderId,
          paymentId: params.paymentId,
          refundId: params.refundId,
          settlementId: params.settlementId,
          reversalOfTransactionId: params.reversalOfTransactionId,
        },
      ],
      { session: txSession },
    );

    const entryDocs = [];
    for (const spec of params.entries) {
      const isSeller = Boolean(spec.sellerId);
      const account = await this.ensureAccount(
        spec.accountCode,
        {
          name: isSeller ? `Seller Payable ${spec.sellerId}` : spec.accountCode.replace(/_/g, ' '),
          accountType: spec.accountCode.startsWith('COMMISSION_REVENUE')
            ? 'REVENUE'
            : spec.accountCode.startsWith('SELLER_PAYABLE')
              ? 'LIABILITY'
              : 'ASSET',
          ownerType: isSeller
            ? 'SELLER'
            : spec.accountCode.startsWith('GATEWAY_CLEARING')
              ? 'GATEWAY'
              : 'PLATFORM',
          ownerId: spec.sellerId ? new Types.ObjectId(spec.sellerId) : null,
          currency: spec.currency,
        },
        txSession,
      );

      entryDocs.push({
        ledgerTransactionId: tx._id,
        financialAccountId: account._id,
        sellerId: spec.sellerId ? new Types.ObjectId(spec.sellerId) : null,
        direction: spec.direction,
        amountPaise: spec.amountPaise,
        currency: spec.currency.toUpperCase(),
      });
    }

    await db.ledgerEntryModel.create(entryDocs, { session: txSession, ordered: true });
    return tx;
  }

  /**
   * Computes commissions using active rules (SELLER > CATEGORY > GLOBAL) and posts
   * a balanced double-entry ORDER_CAPTURE ledger transaction atomically & idempotently.
   */
  async postOrderCaptureLedger(orderId: string, actorUserId?: string): Promise<LedgerTransactionDocument> {
    const db = this.requireDb();
    const orderObjId = new Types.ObjectId(orderId);

    return this.transactionService.runInTransaction(async (txSession) => {
      const idempotencyKey = `order-capture:${orderId}`;
      const existingTx = await db.ledgerTxModel.findOne({ idempotencyKey }).session(txSession);
      if (existingTx) return existingTx;

      const order = await db.orderModel.findById(orderObjId).session(txSession);
      if (!order) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
      }
      if (order.paymentStatus !== 'CAPTURED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Order payment must be CAPTURED before posting capture ledger.',
        });
      }

      const [sellerOrders, payment, rawRules] = await Promise.all([
        db.sellerOrderModel.find({ parentOrderId: order._id }).session(txSession),
        db.paymentModel.findOne({ parentOrderId: order._id, status: 'CAPTURED' }).session(txSession),
        db.commissionRuleModel.find({ isActive: true }).session(txSession).lean(),
      ]);

      const ruleCandidates: CommissionRuleCandidate[] = rawRules.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        scope: r.scope as 'GLOBAL' | 'CATEGORY' | 'SELLER',
        sellerId: r.sellerId ? r.sellerId.toString() : null,
        categoryId: r.categoryId ? r.categoryId.toString() : null,
        commissionType: r.commissionType as 'PERCENTAGE' | 'FIXED' | 'HYBRID',
        percentageBasisPoints: r.percentageBasisPoints,
        fixedAmountPaise: r.fixedAmountPaise,
        effectiveFrom: r.effectiveFrom,
        effectiveTo: r.effectiveTo,
        priority: r.priority,
        isActive: r.isActive,
      }));

      // Allocate based on order.grandTotalPaise so credits always reconcile to captured amount
      const sellerShares: Array<{ sellerId: string; sellerPayablePaise: number; commissionPaise: number }> = [];
      let sumSellerBase = sellerOrders.reduce((s, so) => s + so.sellerPayablePaise, 0);
      if (sumSellerBase <= 0) sumSellerBase = order.grandTotalPaise;

      let allocatedTotal = 0;
      for (let i = 0; i < sellerOrders.length; i++) {
        const so = sellerOrders[i];
        const isLast = i === sellerOrders.length - 1;
        const shareBase = isLast
          ? Math.max(0, order.grandTotalPaise - allocatedTotal)
          : Math.floor((order.grandTotalPaise * so.sellerPayablePaise) / sumSellerBase);
        allocatedTotal += shareBase;

        const rule = resolveCommissionRule(ruleCandidates, {
          sellerId: so.sellerId.toString(),
        });
        const { commissionPaise, percentageBasisPoints } = calculateCommissionPaise(shareBase, rule);
        const netSellerPayable = shareBase - commissionPaise;

        so.commissionPaise = commissionPaise;
        so.commissionBasisPoints = percentageBasisPoints;
        so.sellerPayablePaise = netSellerPayable;
        await so.save({ session: txSession });

        sellerShares.push({
          sellerId: so.sellerId.toString(),
          sellerPayablePaise: netSellerPayable,
          commissionPaise,
        });
      }

      const entries = buildOrderCaptureLedgerEntries({
        totalCapturedPaise: order.grandTotalPaise,
        currency: order.currency,
        sellerShares,
      });

      const tx = await this.postBalancedTransaction(
        {
          transactionType: 'ORDER_CAPTURE',
          currency: order.currency,
          idempotencyKey,
          description: `Captured payment allocation for order ${order.orderNumber}`,
          entries,
          orderId: order._id,
          paymentId: payment?._id,
        },
        txSession,
      );

      await db.auditModel.create(
        [
          {
            actorUserId: actorUserId ? new Types.ObjectId(actorUserId) : undefined,
            actorRole: actorUserId ? 'ADMIN' : 'SYSTEM',
            action: 'LEDGER_TRANSACTION_POSTED',
            resourceType: 'ledger_transactions',
            resourceId: tx._id.toString(),
            outcome: 'SUCCESS',
            metadata: { orderId, totalCapturedPaise: order.grandTotalPaise, ref: tx.transactionRef },
          },
        ],
        { session: txSession },
      );

      return tx;
    });
  }

  // --- Buyer Payment Gateway (Razorpay Test Mode) ---

  async getPaymentStatus(buyerId: string, orderId: string) {
    const db = this.requireDb();
    const order = await db.orderModel
      .findOne({ _id: new Types.ObjectId(orderId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!order) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    const payment = await db.paymentModel.findOne({ parentOrderId: order._id }).sort({ createdAt: -1 }).lean();
    return {
      orderId: order._id.toString(),
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      amountPaise: order.grandTotalPaise,
      currency: order.currency,
      provider: payment?.provider ?? 'simulated',
      providerOrderId: payment?.providerOrderId,
      verified: Boolean(payment?.verified),
      retryEligible: order.orderStatus === 'PENDING_PAYMENT' && order.paymentStatus !== 'CAPTURED',
    };
  }

  async initiateGatewayPayment(buyerId: string, orderId: string) {
    const db = this.requireDb();
    const order = await db.orderModel
      .findOne({ _id: new Types.ObjectId(orderId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!order) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    if (order.paymentStatus === 'CAPTURED') {
      throw new ConflictException({
        code: ERROR_CODES.CONFLICT,
        message: 'Order payment has already been captured.',
      });
    }
    if (order.orderStatus !== 'PENDING_PAYMENT') {
      throw new ConflictException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: `Cannot initiate payment for order in state ${order.orderStatus}.`,
      });
    }

    const gatewayOrder = await this.razorpayProvider.createOrder({
      amountPaise: order.grandTotalPaise,
      currency: order.currency,
      receipt: order.orderNumber,
      notes: { orderId: order._id.toString() },
    });

    await db.paymentModel.create({
      parentOrderId: order._id,
      buyerId: order.buyerId,
      provider: gatewayOrder.provider,
      providerOrderId: gatewayOrder.providerOrderId,
      providerPaymentId: `PENDING-${gatewayOrder.providerOrderId}`,
      amountPaise: order.grandTotalPaise,
      currency: order.currency,
      methodCategory: 'UPI',
      status: 'PENDING',
      idempotencyKey: `gw-init:${gatewayOrder.providerOrderId}`,
      verified: false,
    });

    return gatewayOrder;
  }

  async verifyGatewayPayment(buyerId: string, orderId: string, dto: VerifyPaymentDto) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const orderObjId = new Types.ObjectId(orderId);

    const result = await this.transactionService.runInTransaction(async (txSession) => {
      const order = await db.orderModel
        .findOne({ _id: orderObjId, buyerId: buyerObjId })
        .session(txSession);
      if (!order) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
      }

      const payment = await db.paymentModel
        .findOne({
          parentOrderId: order._id,
          provider: 'razorpay',
          providerOrderId: dto.providerOrderId,
        })
        .session(txSession);
      if (!payment) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Payment record not found.' });
      }

      const validSig = this.razorpayProvider.verifyCheckoutSignature({
        orderId: payment.providerOrderId!,
        paymentId: dto.providerPaymentId,
        signature: dto.signature,
      });
      if (!validSig) {
        throw new UnauthorizedException({
          code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
          message: 'Invalid Razorpay payment signature.',
        });
      }

      if (payment.amountPaise !== order.grandTotalPaise || payment.currency !== order.currency) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: 'Payment amount or currency does not match order total.',
        });
      }

      if (payment.status === 'CAPTURED' && order.paymentStatus === 'CAPTURED') {
        return {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
          status: payment.status,
          verified: true,
          amountPaise: payment.amountPaise,
          currency: payment.currency,
        };
      }

      if (order.orderStatus === 'CANCELLED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Cannot capture payment for a cancelled order.',
        });
      }

      payment.providerPaymentId = dto.providerPaymentId;
      payment.status = 'CAPTURED';
      payment.verified = true;
      payment.paidAt = new Date();
      await payment.save({ session: txSession });

      order.paymentStatus = 'CAPTURED';
      order.orderStatus = 'CONFIRMED';
      await order.save({ session: txSession });

      await db.sellerOrderModel.updateMany(
        { parentOrderId: order._id, orderStatus: 'PENDING_PAYMENT' },
        { $set: { orderStatus: 'CONFIRMED' } },
        { session: txSession },
      );

      return {
        orderId: order._id.toString(),
        paymentId: payment._id.toString(),
        status: payment.status,
        verified: true,
        amountPaise: payment.amountPaise,
        currency: payment.currency,
      };
    });

    await this.postOrderCaptureLedger(orderId);
    return result;
  }

  async handleRazorpayWebhook(rawBody: Buffer, signature: string, eventId: string) {
    const db = this.requireDb();
    const valid = this.razorpayProvider.verifyWebhookSignature(rawBody, signature);
    if (!valid) {
      throw new UnauthorizedException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: 'Invalid webhook signature.',
      });
    }

    let payload: { event?: string; payload?: Record<string, unknown> } = {};
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException({ code: ERROR_CODES.INVALID_REQUEST, message: 'Invalid webhook JSON.' });
    }

    const providerEventId = eventId?.trim() || `evt-${Date.now()}`;
    const existing = await db.webhookEventModel.findOne({ provider: 'razorpay', providerEventId });
    if (existing) {
      return { received: true, duplicate: true };
    }

    try {
      await db.webhookEventModel.create({
        provider: 'razorpay',
        providerEventId,
        eventType: payload.event ?? 'unknown',
        status: 'PROCESSED',
        sanitizedPayload: { event: payload.event ?? 'unknown' },
        processedAt: new Date(),
      });
      return { received: true, duplicate: false };
    } catch (error) {
      if (error && typeof error === 'object' && (error as { code?: number }).code === 11000) {
        return { received: true, duplicate: true };
      }
      throw error;
    }
  }

  // --- Refunds & Settlements ---

  async createSandboxRefund(adminUserId: string, dto: CreateRefundDto) {
    const db = this.requireDb();
    if (!Number.isSafeInteger(dto.amountPaise) || dto.amountPaise <= 0) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Refund amountPaise must be a positive safe integer.',
      });
    }

    const paymentObjId = new Types.ObjectId(dto.paymentId);
    const idempotencyKey = `refund:${dto.paymentId}:${dto.sellerOrderId ?? 'full'}:${dto.amountPaise}`;

    return this.transactionService.runInTransaction(async (txSession) => {
      const existing = await db.refundModel.findOne({ idempotencyKey }).session(txSession);
      if (existing) return existing;

      // Serialize concurrent refunds on the same Payment to prevent snapshot-isolation write skew
      const payment = await db.paymentModel.findOneAndUpdate(
        { _id: paymentObjId, status: 'CAPTURED' },
        { $set: { updatedAt: new Date() } },
        { new: true, session: txSession },
      );
      if (!payment) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Only captured payments can be refunded.',
        });
      }

      const existingRefunds = await db.refundModel
        .find({ paymentId: payment._id, status: { $in: ['REQUESTED', 'PROCESSING', 'PROCESSED'] } })
        .session(txSession);
      const alreadyRefunded = existingRefunds.reduce((s, r) => s + r.amountPaise, 0);
      if (alreadyRefunded + dto.amountPaise > payment.amountPaise) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_REQUEST,
          message: 'Refund amount exceeds remaining captured balance.',
        });
      }

      let sellerId: string | null = null;
      let commissionReversalPaise = 0;
      if (dto.sellerOrderId) {
        const soObjId = new Types.ObjectId(dto.sellerOrderId);
        const so = await db.sellerOrderModel.findById(soObjId).session(txSession);
        if (!so || so.parentOrderId.toString() !== payment.parentOrderId.toString()) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Seller order does not belong to the specified payment order.',
          });
        }
        sellerId = so.sellerId.toString();

        // Incremental proportional commission reversal so partial refunds never double-reverse commission
        const priorSoRefunded = existingRefunds
          .filter((r) => r.sellerOrderId?.toString() === so._id.toString())
          .reduce((s, r) => s + r.amountPaise, 0);
        const orderBase = Math.max(1, so.subtotalPaise + so.shippingPaise - (so.allocatedDiscountPaise ?? 0));
        const priorCommReversed = Math.min(
          so.commissionPaise,
          Math.floor((so.commissionPaise * priorSoRefunded) / orderBase),
        );
        const newCommReversed = Math.min(
          so.commissionPaise,
          Math.floor((so.commissionPaise * (priorSoRefunded + dto.amountPaise)) / orderBase),
        );
        commissionReversalPaise = Math.max(0, Math.min(dto.amountPaise, newCommReversed - priorCommReversed));
      }
      const sellerAdjustmentPaise = dto.amountPaise - commissionReversalPaise;

      const [refund] = await db.refundModel.create(
        [
          {
            orderId: payment.parentOrderId,
            sellerOrderId: dto.sellerOrderId ? new Types.ObjectId(dto.sellerOrderId) : undefined,
            paymentId: payment._id,
            amountPaise: dto.amountPaise,
            currency: payment.currency,
            reason: dto.reason,
            status: 'PROCESSED',
            idempotencyKey,
            processedAt: new Date(),
          },
        ],
        { session: txSession },
      );

      if (sellerId) {
        const entries = buildRefundLedgerEntries({
          totalRefundPaise: dto.amountPaise,
          sellerId,
          sellerAdjustmentPaise,
          commissionReversalPaise,
          currency: payment.currency,
        });
        await this.postBalancedTransaction(
          {
            transactionType: 'REFUND',
            currency: payment.currency,
            idempotencyKey: `refund-ltx:${refund._id.toString()}`,
            description: `Refund reversal: ${dto.reason}`,
            entries,
            orderId: payment.parentOrderId,
            paymentId: payment._id,
            refundId: refund._id,
          },
          txSession,
        );
      }

      await db.auditModel.create(
        [
          {
            actorUserId: new Types.ObjectId(adminUserId),
            actorRole: 'ADMIN',
            action: 'REFUND_CONFIRMED',
            resourceType: 'refunds',
            resourceId: refund._id.toString(),
            outcome: 'SUCCESS',
            metadata: { amountPaise: dto.amountPaise, isSandbox: true },
          },
        ],
        { session: txSession },
      );

      return refund;
    });
  }

  async createDraftSettlement(adminUserId: string, dto: CreateSettlementDto) {
    const db = this.requireDb();
    const sellerObjId = new Types.ObjectId(dto.sellerId);
    const periodStart = new Date(dto.periodStart);
    const periodEnd = new Date(dto.periodEnd);

    try {
      return await this.transactionService.runInTransaction(async (txSession) => {
        const deliveredOrders = await db.sellerOrderModel
          .find({
            sellerId: sellerObjId,
            orderStatus: 'DELIVERED',
            createdAt: { $gte: periodStart, $lte: periodEnd },
          })
          .session(txSession);

        if (deliveredOrders.length === 0) {
          throw new BadRequestException({
            code: ERROR_CODES.RESOURCE_NOT_FOUND,
            message: 'No delivered eligible seller orders found for this period.',
          });
        }

        const existingItems = await db.settlementItemModel
          .find({ sellerOrderId: { $in: deliveredOrders.map((o) => o._id) } })
          .session(txSession);
        const alreadySettledIds = new Set(existingItems.map((i) => i.sellerOrderId.toString()));
        const unsettled = deliveredOrders.filter((o) => !alreadySettledIds.has(o._id.toString()));

        if (unsettled.length === 0) {
          throw new ConflictException({
            code: ERROR_CODES.DUPLICATE_RESOURCE,
            message: 'All eligible seller orders in this period have already been settled.',
          });
        }

        const refunds = await db.refundModel
          .find({
            sellerOrderId: { $in: unsettled.map((o) => o._id) },
            status: 'PROCESSED',
          })
          .session(txSession);
        const refundBySo = new Map<string, number>();
        for (const r of refunds) {
          const key = r.sellerOrderId?.toString();
          if (key) refundBySo.set(key, (refundBySo.get(key) ?? 0) + r.amountPaise);
        }

        const itemDrafts = unsettled
          .map((so) => {
            const grossRefundPaise = refundBySo.get(so._id.toString()) ?? 0;
            // Deduct ONLY the seller's share of the refund (net of proportional commission reversal),
            // matching the exact DEBIT posted to SELLER_PAYABLE in the double-entry ledger.
            const orderBase = Math.max(1, so.subtotalPaise + so.shippingPaise - (so.allocatedDiscountPaise ?? 0));
            const commissionReversalPaise = Math.min(
              so.commissionPaise,
              Math.floor((so.commissionPaise * grossRefundPaise) / orderBase),
            );
            const sellerRefundDebitPaise = Math.max(0, grossRefundPaise - commissionReversalPaise);
            const netAmountPaise = Math.max(0, so.sellerPayablePaise - sellerRefundDebitPaise);
            return { so, refundPaise: sellerRefundDebitPaise, netAmountPaise };
          })
          .filter((d) => d.netAmountPaise > 0);

        if (itemDrafts.length === 0) {
          throw new ConflictException({
            code: ERROR_CODES.DUPLICATE_RESOURCE,
            message: 'All delivered seller orders in this period have been fully refunded.',
          });
        }

        const grossEligibleSalesPaise = itemDrafts.reduce((s, d) => s + d.so.subtotalPaise, 0);
        const commissionPaise = itemDrafts.reduce((s, d) => s + d.so.commissionPaise, 0);
        const refundAdjustmentsPaise = itemDrafts.reduce((s, d) => s + d.refundPaise, 0);
        const netPayablePaise = itemDrafts.reduce((s, d) => s + d.netAmountPaise, 0);

        const [settlement] = await db.settlementModel.create(
          [
            {
              sellerId: sellerObjId,
              settlementRef: generateFinanceRef('STL'),
              periodStart,
              periodEnd,
              grossEligibleSalesPaise,
              commissionPaise,
              refundAdjustmentsPaise,
              otherAdjustmentsPaise: 0,
              netPayablePaise,
              currency: 'INR',
              status: 'ON_HOLD',
            },
          ],
          { session: txSession },
        );

        await db.settlementItemModel.create(
          itemDrafts.map((d) => ({
            settlementId: settlement._id,
            sellerOrderId: d.so._id,
            eligibleAmountPaise: d.so.subtotalPaise,
            commissionPaise: d.so.commissionPaise,
            refundPaise: d.refundPaise,
            adjustmentPaise: 0,
            netAmountPaise: d.netAmountPaise,
          })),
          { session: txSession, ordered: true },
        );

        await db.auditModel.create(
          [
            {
              actorUserId: new Types.ObjectId(adminUserId),
              actorRole: 'ADMIN',
              action: 'SETTLEMENT_CREATED',
              resourceType: 'settlements',
              resourceId: settlement._id.toString(),
              outcome: 'SUCCESS',
              metadata: { netPayablePaise, orderCount: itemDrafts.length },
            },
          ],
          { session: txSession },
        );

        return settlement;
      });
    } catch (error) {
      if (error && typeof error === 'object' && (error as { code?: number }).code === 11000) {
        throw new ConflictException({
          code: ERROR_CODES.DUPLICATE_RESOURCE,
          message: 'One or more seller orders have already been included in another settlement.',
        });
      }
      throw error;
    }
  }

  async postSettlementPayoutLedger(settlementId: string, txSession: ClientSession) {
    const db = this.requireDb();
    const stl = await db.settlementModel.findById(new Types.ObjectId(settlementId)).session(txSession);
    if (!stl) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Settlement not found.' });
    const entries = buildSettlementPayoutLedgerEntries({
      sellerId: stl.sellerId.toString(),
      netPayablePaise: stl.netPayablePaise,
      currency: stl.currency,
    });
    return this.postBalancedTransaction(
      {
        transactionType: 'SETTLEMENT_PAYOUT',
        currency: stl.currency,
        idempotencyKey: `settlement-payout:${stl._id.toString()}`,
        description: `Settlement payout ${stl.settlementRef}`,
        entries,
        settlementId: stl._id,
      },
      txSession,
    );
  }

  // --- Seller Finance Dashboards ---

  async getSellerFinanceSummary(sellerId: string) {
    const db = this.requireDb();
    const sellerObjId = new Types.ObjectId(sellerId);

    const [orders, entries, settlements] = await Promise.all([
      db.sellerOrderModel.find({ sellerId: sellerObjId }).lean(),
      db.ledgerEntryModel.find({ sellerId: sellerObjId }).lean(),
      db.settlementModel.find({ sellerId: sellerObjId }).lean(),
    ]);

    const confirmedOrders = orders.filter((o) => o.orderStatus !== 'PENDING_PAYMENT' && o.orderStatus !== 'CANCELLED');
    const grossEligibleSalesPaise = confirmedOrders.reduce((s, o) => s + o.subtotalPaise, 0);
    const commissionPaise = confirmedOrders.reduce((s, o) => s + (o.commissionPaise ?? 0), 0);

    const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
    const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
    const payableBalancePaise = Math.max(0, credits - debits);

    const settledAmountPaise = settlements
      .filter((s) => s.status === 'PAID')
      .reduce((sum, s) => sum + s.netPayablePaise, 0);

    const heldAmountPaise = confirmedOrders
      .filter((o) => o.orderStatus !== 'DELIVERED')
      .reduce((s, o) => s + (o.sellerPayablePaise ?? 0), 0);

    const sellerOrderIds = orders.map((o) => o._id);
    const processedRefunds = sellerOrderIds.length
      ? await db.refundModel
          .find({ sellerOrderId: { $in: sellerOrderIds }, status: 'PROCESSED' })
          .select('amountPaise')
          .lean()
      : [];
    const refundAdjustmentsPaise = processedRefunds.reduce((s, r) => s + r.amountPaise, 0);

    return {
      sellerId,
      currency: 'INR',
      grossEligibleSalesPaise,
      commissionPaise,
      refundAdjustmentsPaise,
      payableBalancePaise,
      heldAmountPaise,
      settledAmountPaise,
      isTestMode: true,
    };
  }

  async getSellerLedger(sellerId: string, page = 1, limit = 30) {
    const db = this.requireDb();
    const sellerObjId = new Types.ObjectId(sellerId);
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      db.ledgerEntryModel.find({ sellerId: sellerObjId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.ledgerEntryModel.countDocuments({ sellerId: sellerObjId }),
    ]);
    return {
      items: items.map((e) => ({
        id: e._id.toString(),
        ledgerTransactionId: e.ledgerTransactionId.toString(),
        financialAccountId: e.financialAccountId.toString(),
        sellerId: e.sellerId ? e.sellerId.toString() : null,
        direction: e.direction,
        amountPaise: e.amountPaise,
        currency: e.currency,
        createdAt: (e as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getSellerSettlements(sellerId: string) {
    const db = this.requireDb();
    const docs = await db.settlementModel
      .find({ sellerId: new Types.ObjectId(sellerId) })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map((s) => ({
      id: s._id.toString(),
      sellerId: s.sellerId.toString(),
      settlementRef: s.settlementRef,
      periodStart: s.periodStart.toISOString(),
      periodEnd: s.periodEnd.toISOString(),
      grossEligibleSalesPaise: s.grossEligibleSalesPaise,
      commissionPaise: s.commissionPaise,
      refundAdjustmentsPaise: s.refundAdjustmentsPaise,
      otherAdjustmentsPaise: s.otherAdjustmentsPaise,
      netPayablePaise: s.netPayablePaise,
      currency: s.currency,
      status: s.status,
      providerTransferRef: s.providerTransferRef,
      processedAt: s.processedAt?.toISOString(),
      createdAt: (s as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  // --- Admin Finance Portal ---

  async getAdminFinanceSummary() {
    const db = this.requireDb();
    const [payments, txCount, settlements, refunds] = await Promise.all([
      db.paymentModel.find().lean(),
      db.ledgerTxModel.countDocuments(),
      db.settlementModel.find().lean(),
      db.refundModel.find().lean(),
    ]);

    const captured = payments.filter((p) => p.status === 'CAPTURED');
    return {
      totalPayments: payments.length,
      capturedCount: captured.length,
      capturedAmountPaise: captured.reduce((s, p) => s + p.amountPaise, 0),
      failedCount: payments.filter((p) => p.status === 'FAILED').length,
      pendingCount: payments.filter((p) => p.status === 'PENDING').length,
      ledgerTransactionCount: txCount,
      settlementCount: settlements.length,
      refundCount: refunds.length,
      paymentMode: this.configService.get('PAYMENT_MODE', { infer: true }) || 'sandbox',
      isTestMode: true,
    };
  }

  async listAdminPayments(page = 1, limit = 30) {
    const db = this.requireDb();
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.paymentModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.paymentModel.countDocuments(),
    ]);
    return {
      items: docs.map((p) => ({
        id: p._id.toString(),
        parentOrderId: p.parentOrderId.toString(),
        buyerId: p.buyerId.toString(),
        provider: p.provider,
        providerOrderId: p.providerOrderId,
        providerPaymentId: p.providerPaymentId,
        amountPaise: p.amountPaise,
        currency: p.currency,
        methodCategory: p.methodCategory,
        status: p.status,
        verified: p.verified,
        paidAt: p.paidAt?.toISOString(),
        createdAt: (p as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async listAdminLedger(page = 1, limit = 30) {
    const db = this.requireDb();
    const skip = (page - 1) * limit;
    const [txs, total] = await Promise.all([
      db.ledgerTxModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.ledgerTxModel.countDocuments(),
    ]);
    const txIds = txs.map((t) => t._id);
    const entries = txIds.length
      ? await db.ledgerEntryModel.find({ ledgerTransactionId: { $in: txIds } }).lean()
      : [];

    return {
      items: txs.map((t) => ({
        id: t._id.toString(),
        transactionRef: t.transactionRef,
        transactionType: t.transactionType,
        orderId: t.orderId?.toString(),
        currency: t.currency,
        description: t.description,
        createdAt: (t as unknown as { createdAt: Date }).createdAt.toISOString(),
        entries: entries
          .filter((e) => e.ledgerTransactionId.toString() === t._id.toString())
          .map((e) => ({
            id: e._id.toString(),
            direction: e.direction,
            amountPaise: e.amountPaise,
            currency: e.currency,
            sellerId: e.sellerId ? e.sellerId.toString() : null,
          })),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async listAdminSettlements() {
    const db = this.requireDb();
    const docs = await db.settlementModel.find().sort({ createdAt: -1 }).limit(50).lean();
    return docs.map((s) => ({
      id: s._id.toString(),
      sellerId: s.sellerId.toString(),
      settlementRef: s.settlementRef,
      periodStart: s.periodStart.toISOString(),
      periodEnd: s.periodEnd.toISOString(),
      grossEligibleSalesPaise: s.grossEligibleSalesPaise,
      commissionPaise: s.commissionPaise,
      refundAdjustmentsPaise: s.refundAdjustmentsPaise,
      otherAdjustmentsPaise: s.otherAdjustmentsPaise,
      netPayablePaise: s.netPayablePaise,
      currency: s.currency,
      status: s.status,
      createdAt: (s as unknown as { createdAt: Date }).createdAt.toISOString(),
    }));
  }

  async listAdminRefunds() {
    const db = this.requireDb();
    const docs = await db.refundModel.find().sort({ createdAt: -1 }).limit(50).lean();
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

  async getReconciliationIssues() {
    const db = this.requireDb();
    const issues: Array<{ type: string; entityId: string; message: string; severity: 'WARNING' | 'CRITICAL' }> = [];

    const [txs, capturedPayments, failedWebhooks] = await Promise.all([
      db.ledgerTxModel.find().lean(),
      db.paymentModel.find({ status: 'CAPTURED' }).lean(),
      db.webhookEventModel.find({ status: 'FAILED' }).lean(),
    ]);

    for (const tx of txs) {
      const entries = await db.ledgerEntryModel.find({ ledgerTransactionId: tx._id }).lean();
      const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
      const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
      if (debits !== credits) {
        issues.push({
          type: 'UNBALANCED_LEDGER',
          entityId: tx._id.toString(),
          message: `Transaction ${tx.transactionRef} unbalanced: debit=${debits}, credit=${credits}`,
          severity: 'CRITICAL',
        });
      }
    }

    for (const pay of capturedPayments) {
      const hasLedger = await db.ledgerTxModel.exists({ orderId: pay.parentOrderId, transactionType: 'ORDER_CAPTURE' });
      if (!hasLedger) {
        issues.push({
          type: 'CAPTURED_WITHOUT_LEDGER',
          entityId: pay._id.toString(),
          message: `Captured payment ${pay._id.toString()} has no ORDER_CAPTURE ledger transaction yet.`,
          severity: 'WARNING',
        });
      }
    }

    for (const evt of failedWebhooks) {
      issues.push({
        type: 'FAILED_WEBHOOK',
        entityId: evt._id.toString(),
        message: `Webhook ${evt.provider}:${evt.providerEventId} failed processing.`,
        severity: 'WARNING',
      });
    }

    return { issues, checkedAt: new Date().toISOString() };
  }
}
