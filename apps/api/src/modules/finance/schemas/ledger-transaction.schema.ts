import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type LedgerTransactionDocument = HydratedDocument<LedgerTransaction>;

@Schema({ collection: COLLECTIONS.LEDGER_TRANSACTIONS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class LedgerTransaction {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 80 })
  transactionRef: string;

  @Prop({
    type: String,
    enum: ['ORDER_CAPTURE', 'COMMISSION', 'REFUND', 'SETTLEMENT_PAYOUT', 'REVERSAL', 'ADJUSTMENT'],
    required: true,
  })
  transactionType: string;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder' })
  sellerOrderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Payment' })
  paymentId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Refund' })
  refundId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Settlement' })
  settlementId?: Types.ObjectId;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  idempotencyKey: string;

  @Prop({ required: true, trim: true, maxlength: 400 })
  description: string;

  @Prop({ type: Types.ObjectId, ref: 'LedgerTransaction' })
  reversalOfTransactionId?: Types.ObjectId;
}

export const LedgerTransactionSchema = SchemaFactory.createForClass(LedgerTransaction);
LedgerTransactionSchema.index({ transactionRef: 1 }, { unique: true, name: 'uq_ledger_tx_ref' });
LedgerTransactionSchema.index({ idempotencyKey: 1 }, { unique: true, name: 'uq_ledger_tx_idempotency' });
LedgerTransactionSchema.index({ sellerOrderId: 1, createdAt: -1 }, { name: 'idx_ledger_tx_seller_order' });
