import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerKycDocument = HydratedDocument<SellerVerificationDoc>;

@Schema({ collection: COLLECTIONS.SELLER_DOCUMENTS, timestamps: true, strict: true })
export class SellerVerificationDoc {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['PAN_CARD', 'GST_CERTIFICATE', 'ADDRESS_PROOF', 'BANK_PROOF', 'BUSINESS_REGISTRATION', 'IDENTITY_PROOF'],
    required: true,
  })
  documentType: string;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset', required: true })
  fileAssetId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 255 })
  originalFilename: string;

  @Prop({
    type: String,
    enum: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
  })
  verificationStatus: string;

  @Prop({ default: () => new Date() })
  submittedAt: Date;

  @Prop()
  reviewedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop({ trim: true, maxlength: 500 })
  rejectionReason?: string;
}

export const SellerVerificationDocSchema = SchemaFactory.createForClass(SellerVerificationDoc);
SellerVerificationDocSchema.index({ sellerId: 1, documentType: 1 }, { name: 'idx_seller_docs_seller_type' });
SellerVerificationDocSchema.index({ verificationStatus: 1 }, { name: 'idx_seller_docs_status' });
