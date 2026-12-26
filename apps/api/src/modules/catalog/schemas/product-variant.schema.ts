import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ProductVariantDocument = HydratedDocument<ProductVariant>;

@Schema({ collection: COLLECTIONS.PRODUCT_VARIANTS, timestamps: true, strict: true })
export class ProductVariant {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 80 })
  variantCode: string;

  // Justified Mixed field: category-specific variant traits (e.g., shade, volume, finish)
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  attributes: Record<string, string | number>;

  @Prop({ trim: true, maxlength: 40 })
  size?: string;

  @Prop({ trim: true, maxlength: 40 })
  colour?: string;

  @Prop({ trim: true, maxlength: 40 })
  weightOrVolume?: string;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  imageAssetIds: Types.ObjectId[];

  @Prop({ default: true })
  isActive: boolean;
}

export const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);
ProductVariantSchema.index({ productId: 1, variantCode: 1 }, { unique: true, name: 'uq_variant_product_code' });
ProductVariantSchema.index({ productId: 1, isActive: 1 }, { name: 'idx_variant_product_active' });
