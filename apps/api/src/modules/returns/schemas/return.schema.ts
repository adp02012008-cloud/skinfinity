import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ReturnRequestDocument = HydratedDocument<ReturnRequest>;

@Schema({ collection: COLLECTIONS.RETURNS, timestamps: true, strict: true })
export class ReturnRequest {
  @Prop({ trim: true, uppercase: true, maxlength: 60 })
  returnNumber?: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  parentOrderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder', required: true })
  sellerOrderId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  itemRef: string;

  @Prop({ required: true, min: 1, validate: { validator: Number.isInteger, message: 'quantity must be a positive integer' } })
  quantity: number;

  @Prop({ required: true, trim: true, maxlength: 160 })
  reason: string;

  @Prop({ trim: true, maxlength: 1000 })
  description?: string;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  evidenceAssetIds: Types.ObjectId[];

  @Prop({
    type: String,
    enum: ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PICKUP_SCHEDULED', 'RECEIVED', 'INSPECTED', 'COMPLETED', 'CANCELLED'],
    default: 'REQUESTED',
  })
  status: string;

  @Prop({ default: () => new Date() })
  requestedAt: Date;

  @Prop()
  reviewedAt?: Date;

  @Prop()
  receivedAt?: Date;

  @Prop()
  inspectedAt?: Date;

  @Prop({ min: 0, validate: { validator: (v: number) => v === undefined || Number.isInteger(v), message: 'approvedQuantity must be an integer' } })
  approvedQuantity?: number;

  @Prop({ min: 0, default: 0 })
  receivedQuantity?: number;

  @Prop({ min: 0, default: 0 })
  sellableQuantity?: number;

  @Prop({ min: 0, default: 0 })
  unsellableQuantity?: number;

  @Prop({ trim: true, maxlength: 60 })
  inspectionOutcome?: string;

  @Prop({ default: false })
  restocked?: boolean;

  @Prop()
  pickupScheduledAt?: Date;

  @Prop({ trim: true, maxlength: 120 })
  reverseCourierName?: string;

  @Prop({ trim: true, maxlength: 120 })
  reverseTrackingNumber?: string;

  @Prop({ trim: true, maxlength: 600 })
  resolutionDetails?: string;
}

export const ReturnRequestSchema = SchemaFactory.createForClass(ReturnRequest);
ReturnRequestSchema.index({ sellerOrderId: 1, status: 1 }, { name: 'idx_returns_seller_order_status' });
ReturnRequestSchema.index({ sellerId: 1, status: 1 }, { name: 'idx_returns_seller_status' });
ReturnRequestSchema.index({ buyerId: 1, createdAt: -1 }, { name: 'idx_returns_buyer_created' });
