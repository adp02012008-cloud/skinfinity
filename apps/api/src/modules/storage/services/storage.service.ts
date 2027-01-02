import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import type { AppEnv } from '../../../config/env.validation';
import type { AuthContext } from '../../auth/guards/auth.guards';
import type { ProductDocument } from '../../catalog/schemas/product.schema';
import type { SellerDocument } from '../../sellers/schemas/seller.schema';
import { GridFsProvider } from '../providers/gridfs.provider';
import type { FileAssetDocument } from '../schemas/file-asset.schema';
import { evaluateStorageThreshold } from '../storage-provider.interface';
import {
  IMAGE_CATEGORIES,
  PRIVATE_DOCUMENT_CATEGORIES,
  type FileAccessLevel,
  type FileCategory,
} from '../storage.constants';
import { FileValidationService } from './file-validation.service';
import { ImageProcessingService } from './image-processing.service';

export interface UploadedFileResponse {
  id: string;
  category: FileCategory;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  status: string;
  accessLevel: FileAccessLevel;
  publicUrl: string | null;
}

const ATLAS_M0_LIMIT_BYTES = 512 * 1024 * 1024; // Reference default for free M0 monitoring

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly gridFsProvider: GridFsProvider,
    private readonly validationService: FileValidationService,
    private readonly imageProcessing: ImageProcessingService,
    @Optional() @InjectModel('FileAsset') private readonly fileAssetModel?: Model<FileAssetDocument>,
    @Optional() @InjectModel('Product') private readonly productModel?: Model<ProductDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
  ) {}

  private requireModel(): Model<FileAssetDocument> {
    if (!this.fileAssetModel) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.STORAGE_UNAVAILABLE,
        message: 'File storage metadata database is not configured.',
      });
    }
    return this.fileAssetModel;
  }

  private toResponse(asset: FileAssetDocument): UploadedFileResponse {
    const isPublicReady = asset.status === 'READY' && asset.accessLevel === 'PUBLIC';
    return {
      id: asset._id.toString(),
      category: asset.category,
      mimeType: asset.mimeType,
      size: asset.storedSize,
      width: asset.width,
      height: asset.height,
      status: asset.status,
      accessLevel: asset.accessLevel,
      publicUrl: isPublicReady ? `/api/v1/files/public/${asset._id.toString()}` : null,
    };
  }

  async uploadFile(params: {
    buffer: Buffer;
    originalFilename: string;
    category: FileCategory;
    actor: AuthContext;
  }): Promise<UploadedFileResponse> {
    const fileAssetModel = this.requireModel();
    const { detected, sanitizedFilename } = this.validationService.validateUpload(
      params.buffer,
      params.category,
      params.originalFilename,
    );

    const isImage = IMAGE_CATEGORIES.includes(params.category) && detected.isImage;
    // New uploads always start PRIVATE until an explicit business publication rule approves them
    const accessLevel: FileAccessLevel = PRIVATE_DOCUMENT_CATEGORIES.includes(params.category)
      ? 'RESTRICTED'
      : 'PRIVATE';

    const storageKey = `${params.category.toLowerCase()}/${randomUUID()}`;
    const storedFilename = `${randomUUID()}.${isImage ? 'webp' : detected.extension}`;

    const pending = await fileAssetModel.create({
      storageProvider: 'GRIDFS',
      storageKey,
      ownerUserId: new Types.ObjectId(params.actor.userId),
      sellerId: params.actor.sellerId ? new Types.ObjectId(params.actor.sellerId) : undefined,
      category: params.category,
      accessLevel,
      originalFilename: sanitizedFilename,
      storedFilename,
      mimeType: isImage ? 'image/webp' : detected.mimeType,
      extension: isImage ? 'webp' : detected.extension,
      originalSize: params.buffer.length,
      storedSize: 0,
      status: 'UPLOADING',
    });

    let uploadedGridFsId: string | undefined;
    try {
      let dataToStore = params.buffer;
      let width: number | undefined;
      let height: number | undefined;
      let checksum: string;

      if (isImage) {
        const processed = await this.imageProcessing.processImage(params.buffer, params.category);
        dataToStore = processed.buffer;
        width = processed.width;
        height = processed.height;
        checksum = processed.checksum;
      } else {
        checksum = this.imageProcessing.computeChecksum(params.buffer);
      }

      uploadedGridFsId = await this.gridFsProvider.uploadBuffer({
        buffer: dataToStore,
        filename: storedFilename,
        contentType: isImage ? 'image/webp' : detected.mimeType,
        metadata: {
          assetId: pending._id.toString(),
          category: params.category,
          accessLevel,
        },
      });

      const ready = await fileAssetModel.findByIdAndUpdate(
        pending._id,
        {
          $set: {
            gridfsFileId: new Types.ObjectId(uploadedGridFsId),
            storedSize: dataToStore.length,
            width,
            height,
            checksum,
            status: 'READY',
          },
        },
        { new: true },
      );

      if (!ready) {
        throw new Error('Metadata disappeared during upload finalization');
      }
      return this.toResponse(ready);
    } catch (error) {
      // Compensating cleanup so failed uploads never leave public or orphaned files
      if (uploadedGridFsId) {
        await this.gridFsProvider.deleteFile(uploadedGridFsId).catch((cleanupErr) => {
          this.logger.warn(`Failed to clean up orphaned GridFS file: ${(cleanupErr as Error).message}`);
        });
      }
      await fileAssetModel.updateOne({ _id: pending._id }, { $set: { status: 'FAILED' } }).catch(() => undefined);
      throw error;
    }
  }

  private assertCanAccess(asset: FileAssetDocument, actor: AuthContext): void {
    const isOwner = asset.ownerUserId.toString() === actor.userId;
    const isSameSeller =
      Boolean(actor.sellerId && asset.sellerId && asset.sellerId.toString() === actor.sellerId);
    const isSuperAdmin = actor.roles.includes('SUPER_ADMIN');
    const isKyc = PRIVATE_DOCUMENT_CATEGORIES.includes(asset.category);
    const hasAdminDocAccess = isKyc
      ? isSuperAdmin || actor.permissions.includes('seller.approve')
      : isSuperAdmin || actor.permissions.includes('product.read');

    if (!isOwner && !isSameSeller && !hasAdminDocAccess) {
      throw new ForbiddenException({
        code: ERROR_CODES.FILE_ACCESS_DENIED,
        message: 'You do not have permission to access this file.',
      });
    }
  }

  async getMetadata(fileId: Types.ObjectId, actor: AuthContext): Promise<UploadedFileResponse> {
    const asset = await this.requireModel().findById(fileId);
    if (!asset || asset.status === 'DELETED') {
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
    }
    this.assertCanAccess(asset, actor);
    return this.toResponse(asset);
  }

  async getPublicStream(fileId: Types.ObjectId) {
    const asset = await this.requireModel().findById(fileId);
    if (!asset || asset.status !== 'READY' || asset.accessLevel !== 'PUBLIC' || !asset.gridfsFileId) {
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
    }

    // Live publication check: never rely exclusively on READY + PUBLIC metadata flags.
    // Suspended sellers or unapproved/archived products must immediately block direct image URLs.
    if (
      (asset.category === 'PRODUCT_IMAGE' || asset.category === 'PRODUCT_VARIANT_IMAGE') &&
      this.productModel
    ) {
      const approvedProduct = await this.productModel
        .findOne({ imageAssetIds: asset._id, approvalStatus: 'APPROVED' })
        .select('createdBySellerId');
      if (!approvedProduct) {
        throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
      }
      if (this.sellerModel) {
        const eligibleSeller = await this.sellerModel
          .findOne({
            _id: approvedProduct.createdBySellerId,
            verificationStatus: 'APPROVED',
            accountStatus: 'ACTIVE',
          })
          .select('_id');
        if (!eligibleSeller) {
          throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
        }
      }
    }

    return {
      asset,
      stream: this.gridFsProvider.openDownloadStream(asset.gridfsFileId.toString()),
    };
  }

  async getPrivateStream(fileId: Types.ObjectId, actor: AuthContext) {
    const asset = await this.requireModel().findById(fileId);
    if (!asset || asset.status !== 'READY' || !asset.gridfsFileId) {
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
    }
    this.assertCanAccess(asset, actor);
    return {
      asset,
      stream: this.gridFsProvider.openDownloadStream(asset.gridfsFileId.toString()),
    };
  }

  private async isAssetReferenced(assetId: Types.ObjectId): Promise<string | null> {
    if (this.productModel) {
      const productRef = await this.productModel.exists({ imageAssetIds: assetId });
      if (productRef) return 'products';
      const db = this.productModel.db;
      const assetStr = assetId.toString();
      const collectionChecks: Array<{ name: string; filter: Record<string, unknown> }> = [
        { name: 'product_variants', filter: { imageAssetIds: assetId } },
        {
          name: 'product_revisions',
          filter: {
            $or: [
              { 'proposedChanges.imageAssetIds': { $in: [assetId, assetStr] } },
              { 'baseSnapshot.imageAssetIds': { $in: [assetId, assetStr] } },
              { 'proposedChanges.variants.imageAssetIds': { $in: [assetId, assetStr] } },
              { 'baseSnapshot.variants.imageAssetIds': { $in: [assetId, assetStr] } },
            ],
          },
        },
        { name: 'brands', filter: { logoAssetId: assetId } },
        { name: 'categories', filter: { imageAssetId: assetId } },
        { name: 'invoices', filter: { documentAssetId: assetId } },
        { name: 'credit_notes', filter: { documentAssetId: assetId } },
        { name: 'disputes', filter: { evidenceAssetIds: assetId } },
        { name: 'returns', filter: { evidenceAssetIds: assetId } },
        { name: 'reviews', filter: { imageAssetIds: assetId } },
        { name: 'shipment_events', filter: { evidenceAssetId: assetId } },
        { name: 'shipments', filter: { deliveryProofAssetId: assetId } },
        { name: 'support_messages', filter: { attachmentAssetIds: assetId } },
        { name: 'users', filter: { profileImageAssetId: assetId } },
        { name: 'promotions', filter: { bannerImageAssetId: assetId } },
      ];
      if (db?.collection) {
        for (const check of collectionChecks) {
          const found = await db.collection(check.name).findOne(check.filter, { projection: { _id: 1 } });
          if (found) return check.name;
        }
      }
    }
    if (this.sellerModel) {
      const sellerRef = await this.sellerModel.exists({
        $or: [{ logoAssetId: assetId }, { bannerAssetId: assetId }],
      });
      if (sellerRef) return 'sellers';
      if (this.sellerModel.db?.collection) {
        const docRef = await this.sellerModel.db
          .collection('seller_documents')
          .findOne({ fileAssetId: assetId }, { projection: { _id: 1 } });
        if (docRef) return 'seller_documents';
      }
    }
    return null;
  }

  async deleteFile(fileId: Types.ObjectId, actor: AuthContext): Promise<void> {
    const fileAssetModel = this.requireModel();
    const asset = await fileAssetModel.findById(fileId);
    if (!asset || asset.status === 'DELETED') {
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'File not found.' });
    }
    this.assertCanAccess(asset, actor);

    const refCollection = await this.isAssetReferenced(asset._id);
    if (refCollection) {
      throw new ConflictException({
        code: ERROR_CODES.FILE_IN_USE,
        message: `Cannot delete this file because it is still referenced by ${refCollection}.`,
      });
    }

    await fileAssetModel.updateOne({ _id: asset._id }, { $set: { status: 'DELETION_PENDING' } });
    if (asset.gridfsFileId) {
      await this.gridFsProvider.deleteFile(asset.gridfsFileId.toString()).catch((err) => {
        this.logger.warn(`GridFS delete warning: ${(err as Error).message}`);
      });
    }
    await fileAssetModel.updateOne(
      { _id: asset._id },
      { $set: { status: 'DELETED', deletedAt: new Date() } },
    );
  }

  async cleanupUnreferencedUploads(options?: {
    olderThanHours?: number;
    dryRun?: boolean;
    limit?: number;
  }): Promise<{
    dryRun: boolean;
    olderThanHours: number;
    scanned: number;
    skippedReferenced: number;
    protectedAssets: number;
    withinRetention: number;
    inspectionErrors: number;
    candidates: string[];
    estimatedRecoverableBytes: number;
    deletedCount: number;
    deletedBytes: number;
  }> {
    const fileAssetModel = this.requireModel();
    // Conservative defaults: 7 days retention, bounded 50-item batch, dry-run ENABLED (physical deletion OFF)
    const olderThanHours = Math.max(1, options?.olderThanHours ?? 168);
    const dryRun = options?.dryRun ?? true;
    const limit = Math.min(Math.max(1, options?.limit ?? 50), 200);
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);

    const [protectedAssets, withinRetention, assets] = await Promise.all([
      fileAssetModel.countDocuments({
        status: { $in: ['READY', 'FAILED'] },
        category: { $nin: ['PRODUCT_IMAGE', 'PRODUCT_VARIANT_IMAGE'] },
      }),
      fileAssetModel.countDocuments({
        status: { $in: ['READY', 'FAILED'] },
        category: { $in: ['PRODUCT_IMAGE', 'PRODUCT_VARIANT_IMAGE'] },
        createdAt: { $gte: cutoff },
      }),
      fileAssetModel
        .find({
          status: { $in: ['READY', 'FAILED'] },
          category: { $in: ['PRODUCT_IMAGE', 'PRODUCT_VARIANT_IMAGE'] },
          createdAt: { $lt: cutoff },
        })
        .select('_id gridfsFileId status storedSize category')
        .sort({ createdAt: 1 })
        .limit(limit),
    ]);

    let skippedReferenced = 0;
    let inspectionErrors = 0;
    const candidates: string[] = [];
    let estimatedRecoverableBytes = 0;
    let deletedCount = 0;
    let deletedBytes = 0;

    for (const asset of assets) {
      let refCollection: string | null = null;
      try {
        refCollection = await this.isAssetReferenced(asset._id);
      } catch (err) {
        // Fail closed: never delete when reference inspection fails
        inspectionErrors += 1;
        this.logger.warn(`Orphan reference check failed for ${asset._id.toString()}: ${(err as Error).message}`);
        continue;
      }

      if (refCollection) {
        skippedReferenced += 1;
        continue;
      }

      const sizeBytes = typeof asset.storedSize === 'number' && asset.storedSize > 0 ? asset.storedSize : 0;
      candidates.push(asset._id.toString());
      estimatedRecoverableBytes += sizeBytes;

      if (!dryRun) {
        // Exclusive atomic claim prevents concurrent workers from double-deleting the same asset
        const previousStatus = asset.status;
        const claimed = await fileAssetModel.findOneAndUpdate(
          { _id: asset._id, status: { $in: ['READY', 'FAILED'] } },
          { $set: { status: 'DELETION_PENDING' } },
          { new: true },
        );
        if (!claimed) continue;

        // Re-verify reference after acquiring exclusive claim
        let postClaimRef: string | null = null;
        try {
          postClaimRef = await this.isAssetReferenced(asset._id);
        } catch (err) {
          inspectionErrors += 1;
          await fileAssetModel.updateOne({ _id: asset._id, status: 'DELETION_PENDING' }, { $set: { status: previousStatus } });
          this.logger.warn(`Post-claim reference check failed for ${asset._id.toString()}: ${(err as Error).message}`);
          continue;
        }
        if (postClaimRef) {
          skippedReferenced += 1;
          await fileAssetModel.updateOne({ _id: asset._id, status: 'DELETION_PENDING' }, { $set: { status: previousStatus } });
          continue;
        }

        try {
          if (asset.gridfsFileId) {
            await this.gridFsProvider.deleteFile(asset.gridfsFileId.toString());
          }
          await fileAssetModel.updateOne(
            { _id: asset._id, status: 'DELETION_PENDING' },
            { $set: { status: 'DELETED', deletedAt: new Date() } },
          );
          deletedCount += 1;
          deletedBytes += sizeBytes;
        } catch (err) {
          this.logger.warn(`GridFS orphan cleanup failed for ${asset._id.toString()}: ${(err as Error).message}`);
          await fileAssetModel.updateOne({ _id: asset._id, status: 'DELETION_PENDING' }, { $set: { status: previousStatus } });
        }
      }
    }

    return {
      dryRun,
      olderThanHours,
      scanned: assets.length,
      skippedReferenced,
      protectedAssets,
      withinRetention,
      inspectionErrors,
      candidates,
      estimatedRecoverableBytes,
      deletedCount,
      deletedBytes,
    };
  }

  async getAdminUsageReport() {
    const fileAssetModel = this.requireModel();
    const [gridfsStats, byCategory, failedCount] = await Promise.all([
      this.gridFsProvider.getUsageStats(),
      fileAssetModel.aggregate<{ _id: string; count: number; bytes: number }>([
        { $match: { status: 'READY' } },
        { $group: { _id: '$category', count: { $sum: 1 }, bytes: { $sum: '$storedSize' } } },
      ]),
      fileAssetModel.countDocuments({ status: 'FAILED' }),
    ]);

    const threshold = evaluateStorageThreshold(gridfsStats.totalBytes, ATLAS_M0_LIMIT_BYTES, {
      infoPct: this.configService.get('STORAGE_WARNING_INFO_PCT', { infer: true }),
      highPct: this.configService.get('STORAGE_WARNING_HIGH_PCT', { infer: true }),
      criticalPct: this.configService.get('STORAGE_WARNING_CRITICAL_PCT', { infer: true }),
    });

    return {
      provider: 'GRIDFS',
      estimated: true,
      fileCount: gridfsStats.fileCount,
      totalBytes: gridfsStats.totalBytes,
      limitBytes: ATLAS_M0_LIMIT_BYTES,
      usagePercent: threshold.usagePercent,
      warningLevel: threshold.level,
      failedUploads: failedCount,
      byCategory: byCategory.map((item) => ({
        category: item._id,
        count: item.count,
        bytes: item.bytes,
      })),
    };
  }

  async listAdminFiles(page = 1, limit = 20) {
    const fileAssetModel = this.requireModel();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [items, total] = await Promise.all([
      fileAssetModel
        .find({ status: { $ne: 'DELETED' } })
        .select('category accessLevel mimeType storedSize width height status createdAt ownerUserId sellerId')
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit),
      fileAssetModel.countDocuments({ status: { $ne: 'DELETED' } }),
    ]);

    return {
      items: items.map((asset) => ({
        id: asset._id.toString(),
        category: asset.category,
        accessLevel: asset.accessLevel,
        mimeType: asset.mimeType,
        size: asset.storedSize,
        width: asset.width,
        height: asset.height,
        status: asset.status,
      })),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
    };
  }

  assertValidCategory(category: string): FileCategory {
    const allowed = new Set<string>([
      ...IMAGE_CATEGORIES,
      ...PRIVATE_DOCUMENT_CATEGORIES,
    ]);
    if (!allowed.has(category)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid file category.',
      });
    }
    return category as FileCategory;
  }
}
