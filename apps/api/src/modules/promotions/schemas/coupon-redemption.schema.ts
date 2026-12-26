import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type CouponRedemptionDocument = HydratedDocument<CouponRedemption>;

@Schema({ collection: COLLECTIONS.COUPON_REDEMPTIONS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class CouponRedemption {
  @Prop({ type: Types.ObjectId, ref: 'Coupon', required: true })
  couponId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'discountAmountPaise must be an integer' } })
  discountAmountPaise: number;

  @Prop({ type: String, enum: ['RESERVED', 'APPLIED', 'REVERSED'], default: 'APPLIED' })
  status: string;
}

export const CouponRedemptionSchema = SchemaFactory.createForClass(CouponRedemption);
CouponRedemptionSchema.index({ couponId: 1, orderId: 1 }, { unique: true, name: 'uq_coupon_redemption_order' });
CouponRedemptionSchema.index({ couponId: 1, buyerId: 1 }, { name: 'idx_coupon_redemption_buyer' });
