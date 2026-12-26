import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';
import {
  FILE_ACCESS_LEVELS,
  FILE_CATEGORIES,
  FILE_STATUSES,
  type FileAccessLevel,
  type FileCategory,
  type FileStatus,
} from '../storage.constants';

export type FileAssetDocument = HydratedDocument<FileAsset>;

@Schema({ collection: COLLECTIONS.FILE_ASSETS, timestamps: true, strict: true })
export class FileAsset {
  @Prop({ type: String, enum: ['GRIDFS', 'EXTERNAL_OBJECT_STORAGE'], default: 'GRIDFS' })
  storageProvider: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  storageKey: string;

  @Prop({ type: Types.ObjectId })
  gridfsFileId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  ownerUserId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({ type: String, enum: FILE_CATEGORIES, required: true })
  category: FileCategory;

  @Prop({ type: String, enum: FILE_ACCESS_LEVELS, required: true, default: 'PRIVATE' })
  accessLevel: FileAccessLevel;

  @Prop({ required: true, trim: true, maxlength: 255 })
  originalFilename: string;

  @Prop({ required: true, trim: true, maxlength: 255 })
  storedFilename: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  mimeType: string;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 16 })
  extension: string;

  @Prop({ required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'originalSize must be an integer' } })
  originalSize: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'storedSize must be an integer' } })
  storedSize: number;

  @Prop({ min: 1 })
  width?: number;

  @Prop({ min: 1 })
  height?: number;

  @Prop({ trim: true, maxlength: 64 })
  checksum?: string;

  @Prop({ type: String, enum: FILE_STATUSES, default: 'UPLOADING' })
  status: FileStatus;

  @Prop()
  deletedAt?: Date;
}

export const FileAssetSchema = SchemaFactory.createForClass(FileAsset);
FileAssetSchema.index({ gridfsFileId: 1 }, { sparse: true, name: 'idx_file_assets_gridfs_id' });
FileAssetSchema.index({ ownerUserId: 1, category: 1, status: 1 }, { name: 'idx_file_assets_owner_cat' });
FileAssetSchema.index({ sellerId: 1, category: 1, status: 1 }, { name: 'idx_file_assets_seller_cat' });
FileAssetSchema.index({ status: 1, createdAt: 1 }, { name: 'idx_file_assets_cleanup' });
FileAssetSchema.index({ ownerUserId: 1, checksum: 1 }, { sparse: true, name: 'idx_file_assets_owner_checksum' });
