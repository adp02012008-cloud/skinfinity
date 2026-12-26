import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type RefundDocument = HydratedDocument<Refund>;

@Schema({ collection: COLLECTIONS.REFUNDS, timestamps: true, strict: true })
export class Refund {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder' })
  sellerOrderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true })
  paymentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ReturnRequest' })
  returnId?: Types.ObjectId;

  @Prop({ required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'amountPaise must be a positive integer' } })
  amountPaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ required: true, trim: true, maxlength: 400 })
  reason: string;

  @Prop({ trim: true, maxlength: 120 })
  providerRefundId?: string;

  @Prop({ type: String, enum: ['REQUESTED', 'PROCESSING', 'PROCESSED', 'FAILED', 'CANCELLED'], default: 'REQUESTED' })
  status: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  idempotencyKey: string;

  @Prop()
  processedAt?: Date;
}

export const RefundSchema = SchemaFactory.createForClass(Refund);
RefundSchema.index({ idempotencyKey: 1 }, { unique: true, name: 'uq_refunds_idempotency' });
RefundSchema.index({ paymentId: 1, status: 1 }, { name: 'idx_refunds_payment_status' });
