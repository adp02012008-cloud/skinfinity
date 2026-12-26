import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type PaymentAttemptDocument = HydratedDocument<PaymentAttempt>;

@Schema({ collection: COLLECTIONS.PAYMENT_ATTEMPTS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class PaymentAttempt {
  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true })
  paymentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 100 })
  attemptRef: string;

  @Prop({ trim: true, maxlength: 120 })
  providerRef?: string;

  @Prop({ type: String, enum: ['INITIATED', 'SUCCEEDED', 'FAILED', 'CANCELLED'], default: 'INITIATED' })
  status: string;

  @Prop({ trim: true, maxlength: 80 })
  failureCode?: string;

  @Prop({ trim: true, maxlength: 300 })
  failureDescription?: string;
}

export const PaymentAttemptSchema = SchemaFactory.createForClass(PaymentAttempt);
PaymentAttemptSchema.index({ paymentId: 1, createdAt: -1 }, { name: 'idx_payment_attempts_payment' });
PaymentAttemptSchema.index({ attemptRef: 1 }, { unique: true, name: 'uq_payment_attempt_ref' });
