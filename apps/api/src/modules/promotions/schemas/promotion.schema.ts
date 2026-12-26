import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type PromotionDocument = HydratedDocument<Promotion>;

@Schema({ collection: COLLECTIONS.PROMOTIONS, timestamps: true, strict: true })
export class Promotion {
  @Prop({ required: true, trim: true, maxlength: 140 })
  name: string;

  @Prop({ trim: true, maxlength: 600 })
  description?: string;

  @Prop({ type: String, enum: ['BANNER', 'FLASH_DEAL', 'CATEGORY_SALE', 'SELLER_CAMPAIGN'], required: true })
  promotionType: string;

  @Prop({ type: [Types.ObjectId], ref: 'Product', default: [] })
  eligibleProductIds: Types.ObjectId[];

  @Prop({ type: [Types.ObjectId], ref: 'Category', default: [] })
  eligibleCategoryIds: Types.ObjectId[];

  @Prop({ type: [Types.ObjectId], ref: 'Seller', default: [] })
  eligibleSellerIds: Types.ObjectId[];

  @Prop({ required: true })
  startsAt: Date;

  @Prop({ required: true })
  endsAt: Date;

  @Prop({ default: true })
  isActive: boolean;
}

export const PromotionSchema = SchemaFactory.createForClass(Promotion);
PromotionSchema.index({ isActive: 1, startsAt: 1, endsAt: 1 }, { name: 'idx_promotions_active_window' });
