import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type CheckoutSessionDocument = HydratedDocument<CheckoutSession>;

@Schema({ collection: COLLECTIONS.CHECKOUT_SESSIONS, timestamps: true, strict: true })
export class CheckoutSession {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  idempotencyKey: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  cartSnapshot: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  pricingSnapshot: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  addressSnapshot: Record<string, unknown>;

  @Prop({
    type: String,
    enum: ['OPEN', 'RESERVED', 'ORDER_CREATED', 'EXPIRED', 'FAILED', 'CANCELLED'],
    default: 'OPEN',
  })
  status: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;
}

export const CheckoutSessionSchema = SchemaFactory.createForClass(CheckoutSession);
CheckoutSessionSchema.index({ buyerId: 1, idempotencyKey: 1 }, { unique: true, name: 'uq_checkout_buyer_idem' });
CheckoutSessionSchema.index({ status: 1, expiresAt: 1 }, { name: 'idx_checkout_status_expiry' });
