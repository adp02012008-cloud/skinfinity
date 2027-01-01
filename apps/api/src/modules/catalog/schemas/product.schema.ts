import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ collection: COLLECTIONS.PRODUCTS, timestamps: true, strict: true })
export class Product {
  @Prop({ required: true, trim: true, minlength: 2, maxlength: 200 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 220 })
  slug: string;

  @Prop({ required: true, trim: true, maxlength: 5000 })
  description: string;

  @Prop({ trim: true, maxlength: 300 })
  shortDescription?: string;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  categoryId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Brand' })
  brandId?: Types.ObjectId;

  // Justified Mixed field: category-specific validated key-value product attributes
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  attributes: Record<string, string | number | boolean>;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  imageAssetIds: Types.ObjectId[];

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  createdBySellerId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ARCHIVED'],
    default: 'DRAFT',
  })
  approvalStatus: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  approvedBy?: Types.ObjectId;

  @Prop()
  approvedAt?: Date;

  @Prop({ trim: true, maxlength: 500 })
  rejectionReason?: string;

  @Prop({ type: [String], default: [] })
  searchKeywords: string[];

  @Prop({ default: 0, min: 0, max: 5 })
  averageRating: number;

  @Prop({ default: 0, min: 0, validate: { validator: Number.isInteger, message: 'reviewCount must be an integer' } })
  reviewCount: number;

  @Prop({ trim: true, maxlength: 160 })
  seoTitle?: string;

  @Prop({ trim: true, maxlength: 320 })
  seoDescription?: string;

  @Prop({ default: 1, min: 1, validate: { validator: Number.isInteger, message: 'catalogueVersion must be an integer' } })
  catalogueVersion?: number;

  @Prop({ trim: true, uppercase: true, maxlength: 40 })
  referenceCode?: string;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({ slug: 1 }, { unique: true, name: 'uq_products_slug' });
ProductSchema.index({ referenceCode: 1 }, { unique: true, sparse: true, name: 'uq_products_reference_code' });
ProductSchema.index({ approvalStatus: 1, categoryId: 1, createdAt: -1 }, { name: 'idx_products_approval_cat' });
ProductSchema.index({ brandId: 1, approvalStatus: 1 }, { name: 'idx_products_brand_approval' });
ProductSchema.index(
  { name: 'text', shortDescription: 'text', searchKeywords: 'text' },
  { name: 'idx_products_text_search', weights: { name: 10, searchKeywords: 5, shortDescription: 2 } },
);
