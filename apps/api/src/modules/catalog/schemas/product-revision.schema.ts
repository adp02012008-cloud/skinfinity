import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ProductRevisionDocument = HydratedDocument<ProductRevision>;

export interface ProductRevisionVariantSnapshot {
  variantId?: string;
  variantCode: string;
  size?: string;
  colour?: string;
  weightOrVolume?: string;
  attributes?: Record<string, string | number | boolean>;
  imageAssetIds?: string[];
  isActive: boolean;
}

export interface ProductRevisionSnapshot {
  name?: string;
  shortDescription?: string;
  description?: string;
  categoryId?: string;
  brandId?: string | null;
  attributes?: Record<string, string | number | boolean>;
  imageAssetIds?: string[];
  seoTitle?: string;
  seoDescription?: string;
  variants?: ProductRevisionVariantSnapshot[];
}

@Schema({ collection: COLLECTIONS.PRODUCT_REVISIONS, timestamps: true, strict: true })
export class ProductRevision {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  requestedBySellerId: Types.ObjectId;

  @Prop({ default: 1, min: 1 })
  baseCatalogueVersion?: number;

  @Prop({
    type: String,
    enum: ['PENDING_APPROVAL', 'APPROVING', 'APPROVED', 'REJECTED'],
    default: 'PENDING_APPROVAL',
  })
  status: 'PENDING_APPROVAL' | 'APPROVING' | 'APPROVED' | 'REJECTED';

  @Prop({ type: MongooseSchema.Types.Mixed, required: true, default: {} })
  baseSnapshot: ProductRevisionSnapshot;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true, default: {} })
  proposedChanges: ProductRevisionSnapshot;

  @Prop({ trim: true, maxlength: 500 })
  reason?: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop()
  reviewedAt?: Date;

  @Prop({ trim: true, maxlength: 500 })
  rejectionReason?: string;
}

export const ProductRevisionSchema = SchemaFactory.createForClass(ProductRevision);
ProductRevisionSchema.index({ productId: 1, status: 1, createdAt: -1 }, { name: 'idx_revision_product_status' });
ProductRevisionSchema.index(
  { productId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['PENDING_APPROVAL', 'APPROVING'] } },
    name: 'uq_revision_one_pending_per_product',
  },
);
ProductRevisionSchema.index({ requestedBySellerId: 1, createdAt: -1 }, { name: 'idx_revision_seller' });
