import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerServiceabilityDocument = HydratedDocument<SellerServiceability>;

@Schema({ collection: COLLECTIONS.SELLER_SERVICEABILITY, timestamps: true, strict: true })
export class SellerServiceability {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  pinCodes: string[];

  @Prop({ type: [String], default: [] })
  states: string[];

  @Prop({
    required: true,
    default: 0,
    min: 0,
    validate: { validator: Number.isSafeInteger, message: 'shippingChargePaise must be an integer' },
  })
  shippingChargePaise: number;

  @Prop({
    min: 0,
    validate: { validator: (v: number) => v === undefined || Number.isSafeInteger(v), message: 'freeShippingThresholdPaise must be an integer' },
  })
  freeShippingThresholdPaise?: number;

  @Prop({ required: true, min: 0, max: 60, validate: { validator: Number.isInteger, message: 'estimatedMinDays must be an integer' } })
  estimatedMinDays: number;

  @Prop({ required: true, min: 0, max: 90, validate: { validator: Number.isInteger, message: 'estimatedMaxDays must be an integer' } })
  estimatedMaxDays: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const SellerServiceabilitySchema = SchemaFactory.createForClass(SellerServiceability);
SellerServiceabilitySchema.index({ sellerId: 1, isActive: 1 }, { name: 'idx_serviceability_seller_active' });
SellerServiceabilitySchema.index({ pinCodes: 1, isActive: 1 }, { name: 'idx_serviceability_pincodes' });
