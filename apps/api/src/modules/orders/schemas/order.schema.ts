import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type OrderDocument = HydratedDocument<Order>;

@Schema({ collection: COLLECTIONS.ORDERS, timestamps: true, strict: true })
export class Order {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 60 })
  orderNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  contactSnapshot: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  billingAddressSnapshot: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  deliveryAddressSnapshot: Record<string, unknown>;

  @Prop({ type: [MongooseSchema.Types.Mixed], required: true })
  itemSnapshots: Array<Record<string, unknown>>;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'subtotalPaise must be an integer' } })
  subtotalPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'discountPaise must be an integer' } })
  discountPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'shippingPaise must be an integer' } })
  shippingPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'taxPaise must be an integer' } })
  taxPaise: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'grandTotalPaise must be an integer' } })
  grandTotalPaise: number;

  @Prop({
    type: String,
    enum: ['PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'],
    default: 'PENDING',
  })
  paymentStatus: string;

  @Prop({
    type: String,
    enum: ['PENDING_PAYMENT', 'CONFIRMED', 'PARTIALLY_FULFILLED', 'COMPLETED', 'CANCELLED', 'PARTIALLY_CANCELLED'],
    default: 'PENDING_PAYMENT',
  })
  orderStatus: string;

  @Prop({ trim: true, maxlength: 500 })
  cancellationReason?: string;

  @Prop()
  cancelledAt?: Date;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index({ orderNumber: 1 }, { unique: true, name: 'uq_orders_number' });
OrderSchema.index({ buyerId: 1, createdAt: -1 }, { name: 'idx_orders_buyer_created' });
OrderSchema.index({ orderStatus: 1, paymentStatus: 1 }, { name: 'idx_orders_status_payment' });
