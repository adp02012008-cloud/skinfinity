import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerOrderDocument = HydratedDocument<SellerOrder>;

@Schema({ collection: COLLECTIONS.SELLER_ORDERS, timestamps: true, strict: true })
export class SellerOrder {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  parentOrderId: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 60 })
  sellerOrderNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: [MongooseSchema.Types.Mixed], required: true })
  itemSnapshots: Array<Record<string, unknown>>;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'subtotalPaise must be an integer' } })
  subtotalPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'allocatedDiscountPaise must be an integer' } })
  allocatedDiscountPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'shippingPaise must be an integer' } })
  shippingPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'taxPaise must be an integer' } })
  taxPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'commissionPaise must be an integer' } })
  commissionPaise: number;

  @Prop({ required: true, default: 0, min: 0, max: 10000, validate: { validator: Number.isInteger, message: 'commissionBasisPoints must be an integer' } })
  commissionBasisPoints: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'sellerPayablePaise must be an integer' } })
  sellerPayablePaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({
    type: String,
    enum: ['PENDING_PAYMENT', 'CONFIRMED', 'ACCEPTED', 'PACKING', 'READY_TO_SHIP', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
    default: 'PENDING_PAYMENT',
  })
  orderStatus: string;

  @Prop({ trim: true, maxlength: 500 })
  cancellationReason?: string;

  @Prop()
  cancelledAt?: Date;
}

export const SellerOrderSchema = SchemaFactory.createForClass(SellerOrder);
SellerOrderSchema.index({ sellerOrderNumber: 1 }, { unique: true, name: 'uq_seller_orders_number' });
SellerOrderSchema.index({ parentOrderId: 1 }, { name: 'idx_seller_orders_parent' });
SellerOrderSchema.index({ sellerId: 1, orderStatus: 1, createdAt: -1 }, { name: 'idx_seller_orders_seller_status' });
