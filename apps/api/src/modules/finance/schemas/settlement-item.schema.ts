import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SettlementItemDocument = HydratedDocument<SettlementItem>;

@Schema({ collection: COLLECTIONS.SETTLEMENT_ITEMS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class SettlementItem {
  @Prop({ type: Types.ObjectId, ref: 'Settlement', required: true })
  settlementId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder', required: true })
  sellerOrderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'LedgerTransaction' })
  ledgerTransactionId?: Types.ObjectId;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'eligibleAmountPaise must be an integer' } })
  eligibleAmountPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'commissionPaise must be an integer' } })
  commissionPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'refundPaise must be an integer' } })
  refundPaise: number;

  @Prop({ required: true, default: 0, validate: { validator: Number.isSafeInteger, message: 'adjustmentPaise must be an integer' } })
  adjustmentPaise: number;

  @Prop({ required: true, validate: { validator: Number.isSafeInteger, message: 'netAmountPaise must be an integer' } })
  netAmountPaise: number;
}

export const SettlementItemSchema = SchemaFactory.createForClass(SettlementItem);
SettlementItemSchema.index({ sellerOrderId: 1 }, { unique: true, name: 'uq_settlement_items_seller_order' });
SettlementItemSchema.index({ settlementId: 1 }, { name: 'idx_settlement_items_settlement' });
