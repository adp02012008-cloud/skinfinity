import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type BrandDocument = HydratedDocument<Brand>;

@Schema({ collection: COLLECTIONS.BRANDS, timestamps: true, strict: true })
export class Brand {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 120 })
  normalizedName: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 120 })
  slug: string;

  @Prop({ trim: true, maxlength: 600 })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  logoAssetId?: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['PENDING', 'VERIFIED', 'REJECTED'],
    default: 'PENDING',
  })
  verificationStatus: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const BrandSchema = SchemaFactory.createForClass(Brand);
BrandSchema.index({ slug: 1 }, { unique: true, name: 'uq_brands_slug' });
BrandSchema.index({ normalizedName: 1 }, { unique: true, name: 'uq_brands_normalized_name' });
