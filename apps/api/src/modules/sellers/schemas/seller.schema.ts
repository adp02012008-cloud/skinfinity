import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerDocument = HydratedDocument<Seller>;

@Schema({ collection: COLLECTIONS.SELLERS, timestamps: true, strict: true })
export class Seller {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  ownerUserId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 160 })
  businessName: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  storeName: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 120 })
  storeSlug: string;

  @Prop({
    type: String,
    enum: ['INDIVIDUAL', 'PROPRIETORSHIP', 'PARTNERSHIP', 'LLP', 'PRIVATE_LIMITED', 'OTHER'],
    default: 'INDIVIDUAL',
  })
  businessType: string;

  @Prop({ trim: true, maxlength: 1000 })
  description?: string;

  @Prop({ trim: true, maxlength: 254 })
  contactEmail?: string;

  @Prop({ trim: true, maxlength: 20 })
  contactPhone?: string;

  @Prop({
    type: {
      line1: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      pinCode: { type: String, trim: true },
      country: { type: String, default: 'IN' },
    },
    _id: false,
  })
  businessAddress?: {
    line1?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    country?: string;
  };

  @Prop({ trim: true, uppercase: true, select: false, maxlength: 15 })
  gstin?: string;

  @Prop({ trim: true, uppercase: true, select: false, maxlength: 10 })
  pan?: string;

  @Prop({
    type: String,
    enum: ['DRAFT', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'],
    default: 'DRAFT',
  })
  verificationStatus: string;

  @Prop({ trim: true, maxlength: 500 })
  verificationNotes?: string;

  @Prop({
    type: String,
    enum: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'],
    default: 'ACTIVE',
  })
  accountStatus: string;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  logoAssetId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  bannerAssetId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'CommissionRule' })
  commissionRuleId?: Types.ObjectId;

  @Prop({ trim: true, uppercase: true, maxlength: 40 })
  referenceCode?: string;
}

export const SellerSchema = SchemaFactory.createForClass(Seller);
SellerSchema.index({ storeSlug: 1 }, { unique: true, name: 'uq_sellers_store_slug' });
SellerSchema.index({ referenceCode: 1 }, { unique: true, sparse: true, name: 'uq_sellers_reference_code' });
SellerSchema.index({ ownerUserId: 1 }, { name: 'idx_sellers_owner' });
SellerSchema.index({ verificationStatus: 1, accountStatus: 1 }, { name: 'idx_sellers_status' });
