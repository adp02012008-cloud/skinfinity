import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type WishlistDocument = HydratedDocument<Wishlist>;

@Schema({ collection: COLLECTIONS.WISHLISTS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class Wishlist {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerListing', default: null })
  listingId: Types.ObjectId | null;
}

export const WishlistSchema = SchemaFactory.createForClass(Wishlist);
WishlistSchema.index({ buyerId: 1, productId: 1 }, { unique: true, name: 'uq_wishlist_buyer_product' });
