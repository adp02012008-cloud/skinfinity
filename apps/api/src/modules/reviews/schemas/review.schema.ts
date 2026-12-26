import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ collection: COLLECTIONS.REVIEWS, timestamps: true, strict: true })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder' })
  verifiedSellerOrderId?: Types.ObjectId;

  @Prop({
    required: true,
    min: 1,
    max: 5,
    validate: { validator: Number.isInteger, message: 'rating must be an integer between 1 and 5' },
  })
  rating: number;

  @Prop({ trim: true, maxlength: 160 })
  title?: string;

  @Prop({ trim: true, maxlength: 2000 })
  description?: string;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  imageAssetIds: Types.ObjectId[];

  @Prop({ type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'], default: 'PENDING' })
  moderationStatus: string;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index(
  { buyerId: 1, productId: 1, verifiedSellerOrderId: 1 },
  { unique: true, sparse: true, name: 'uq_reviews_verified_purchase' },
);
ReviewSchema.index({ productId: 1, moderationStatus: 1, createdAt: -1 }, { name: 'idx_reviews_product_approved' });
