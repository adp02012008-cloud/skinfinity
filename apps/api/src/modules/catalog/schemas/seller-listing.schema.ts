import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerListingDocument = HydratedDocument<SellerListing>;

@Schema({ collection: COLLECTIONS.SELLER_LISTINGS, timestamps: true, strict: true })
export class SellerListing {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ProductVariant', default: null })
  variantId: Types.ObjectId | null;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 80 })
  sellerSku: string;

  @Prop({
    required: true,
    min: 0,
    validate: { validator: Number.isSafeInteger, message: 'sellingPricePaise must be a non-negative integer' },
  })
  sellingPricePaise: number;

  @Prop({
    required: true,
    min: 0,
    validate: { validator: Number.isSafeInteger, message: 'mrpPaise must be a non-negative integer' },
  })
  mrpPaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({
    type: String,
    enum: ['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'],
    default: 'DRAFT',
  })
  listingStatus: string;

  @Prop({
    type: String,
    enum: ['SELLER_MANAGED'],
    default: 'SELLER_MANAGED',
  })
  fulfilmentType: string;

  @Prop({ default: 7, min: 0, max: 60, validate: { validator: Number.isInteger, message: 'returnWindowDays must be an integer' } })
  returnWindowDays: number;
}

export const SellerListingSchema = SchemaFactory.createForClass(SellerListing);
SellerListingSchema.pre('validate', function () {
  if (this.sellingPricePaise > this.mrpPaise) {
    throw new Error('sellingPricePaise cannot exceed mrpPaise');
  }
});
SellerListingSchema.index({ sellerSku: 1 }, { unique: true, name: 'uq_listing_global_sku' });
SellerListingSchema.index({ sellerId: 1, sellerSku: 1 }, { unique: true, name: 'uq_listing_seller_sku' });
SellerListingSchema.index(
  { sellerId: 1, productId: 1, variantId: 1 },
  {
    unique: true,
    partialFilterExpression: { listingStatus: { $in: ['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED'] } },
    name: 'uq_listing_seller_product_variant_nonarchived',
  },
);
SellerListingSchema.index({ productId: 1, listingStatus: 1, sellingPricePaise: 1 }, { name: 'idx_listing_product_active_price' });
SellerListingSchema.index({ sellerId: 1, listingStatus: 1 }, { name: 'idx_listing_seller_status' });
