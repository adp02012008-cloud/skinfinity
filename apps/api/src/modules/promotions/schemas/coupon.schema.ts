import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type CouponDocument = HydratedDocument<Coupon>;

@Schema({ collection: COLLECTIONS.COUPONS, timestamps: true, strict: true })
export class Coupon {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 40 })
  code: string;

  @Prop({ type: String, enum: ['PERCENTAGE', 'FIXED'], required: true })
  discountType: string;

  @Prop({ required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'discountValue must be a positive integer' } })
  discountValue: number;

  @Prop({ default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'minOrderAmountPaise must be an integer' } })
  minOrderAmountPaise: number;

  @Prop({ min: 0, validate: { validator: (v: number) => v === undefined || Number.isSafeInteger(v), message: 'maxDiscountPaise must be an integer' } })
  maxDiscountPaise?: number;

  @Prop({ type: [Types.ObjectId], ref: 'Seller', default: [] })
  eligibleSellerIds: Types.ObjectId[];

  @Prop({ type: [Types.ObjectId], ref: 'Category', default: [] })
  eligibleCategoryIds: Types.ObjectId[];

  @Prop({ min: 1 })
  usageLimit?: number;

  @Prop({ default: 1, min: 1 })
  perUserLimit: number;

  @Prop({ required: true })
  startsAt: Date;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: true })
  isActive: boolean;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);
CouponSchema.index({ code: 1 }, { unique: true, name: 'uq_coupons_code' });
CouponSchema.index({ isActive: 1, startsAt: 1, expiresAt: 1 }, { name: 'idx_coupons_active_window' });
