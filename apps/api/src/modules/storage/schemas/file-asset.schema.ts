import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type FileAssetDocument = HydratedDocument<FileAsset>;

@Schema({ collection: COLLECTIONS.FILE_ASSETS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class FileAsset {
  @Prop({ type: String, enum: ['GRIDFS', 'EXTERNAL_OBJECT_STORAGE'], default: 'GRIDFS' })
  storageProvider: string;

  @Prop({ type: Types.ObjectId, required: true })
  storageFileId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  ownerUserId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({
    type: String,
    enum: [
      'PRODUCT_IMAGE',
      'CATEGORY_IMAGE',
      'BRAND_LOGO',
      'SELLER_LOGO',
      'SELLER_BANNER',
      'PROFILE_IMAGE',
      'SELLER_KYC_DOCUMENT',
      'RETURN_EVIDENCE',
      'DELIVERY_PROOF',
      'SUPPORT_ATTACHMENT',
      'INVOICE_DOCUMENT',
    ],
    required: true,
  })
  fileCategory: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  mimeType: string;

  @Prop({ required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'sizeBytes must be a positive integer' } })
  sizeBytes: number;

  @Prop({ required: true, trim: true, maxlength: 255 })
  originalFilename: string;

  @Prop({ type: String, enum: ['PUBLIC', 'PRIVATE'], required: true, default: 'PRIVATE' })
  accessClassification: string;

  @Prop({ type: String, enum: ['PENDING', 'UPLOADED', 'FAILED', 'DELETED'], default: 'UPLOADED' })
  uploadStatus: string;

  @Prop({ type: String, enum: ['ACTIVE', 'PENDING_DELETE', 'DELETED'], default: 'ACTIVE' })
  deletionStatus: string;
}

export const FileAssetSchema = SchemaFactory.createForClass(FileAsset);
FileAssetSchema.index({ storageProvider: 1, storageFileId: 1 }, { unique: true, name: 'uq_file_assets_provider_id' });
FileAssetSchema.index({ ownerUserId: 1, fileCategory: 1 }, { name: 'idx_file_assets_owner_cat' });
FileAssetSchema.index({ deletionStatus: 1, createdAt: 1 }, { name: 'idx_file_assets_cleanup' });
