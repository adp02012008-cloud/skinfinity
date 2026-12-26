import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type PaymentDocument = HydratedDocument<Payment>;

@Schema({ collection: COLLECTIONS.PAYMENTS, timestamps: true, strict: true })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  parentOrderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 40 })
  provider: string;

  @Prop({ trim: true, maxlength: 120 })
  providerOrderId?: string;

  @Prop({ trim: true, maxlength: 120 })
  providerPaymentId?: string;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'amountPaise must be an integer' } })
  amountPaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ type: String, enum: ['UPI', 'CARD', 'NETBANKING', 'WALLET', 'COD', 'SIMULATED'], default: 'SIMULATED' })
  methodCategory: string;

  @Prop({
    type: String,
    enum: ['CREATED', 'PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
    default: 'CREATED',
  })
  status: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  idempotencyKey: string;

  @Prop({ default: false })
  verified: boolean;

  @Prop()
  paidAt?: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ idempotencyKey: 1 }, { unique: true, name: 'uq_payments_idempotency' });
PaymentSchema.index({ provider: 1, providerPaymentId: 1 }, { unique: true, sparse: true, name: 'uq_payments_provider_pid' });
PaymentSchema.index({ parentOrderId: 1, status: 1 }, { name: 'idx_payments_order_status' });
