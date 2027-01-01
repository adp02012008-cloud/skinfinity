import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { escapeRegex } from '../../common/utils/filter-safety.util';
import type { AuditLogDocument } from '../audit/schemas/audit-log.schema';
import { ADMIN_ROLES } from '../auth/constants/role-permissions';
import type { AuthContext } from '../auth/guards/auth.guards';
import type { BrandDocument } from '../catalog/schemas/brand.schema';
import type { CategoryDocument } from '../catalog/schemas/category.schema';
import type { ProductDocument } from '../catalog/schemas/product.schema';
import type { ProductRevisionDocument } from '../catalog/schemas/product-revision.schema';
import type { ProductVariantDocument } from '../catalog/schemas/product-variant.schema';
import type { SellerListingDocument } from '../catalog/schemas/seller-listing.schema';
import type { CommissionRuleDocument } from '../finance/schemas/commission-rule.schema';
import type { InventoryMovementDocument } from '../inventory/schemas/inventory-movement.schema';
import type { InventoryDocument } from '../inventory/schemas/inventory.schema';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import type { PromotionDocument } from '../promotions/schemas/promotion.schema';
import type { SellerKycDocument } from '../sellers/schemas/seller-document.schema';
import type { SellerDocument } from '../sellers/schemas/seller.schema';
import type { SettingDocument } from '../settings/schemas/setting.schema';
import type { FileAssetDocument } from '../storage/schemas/file-asset.schema';
import { StorageService } from '../storage/services/storage.service';
import { IMAGE_CATEGORIES } from '../storage/storage.constants';
import type { PermissionDocument } from '../users/schemas/permission.schema';
import type { RoleDocument } from '../users/schemas/role.schema';
import type { SessionDocument } from '../users/schemas/session.schema';
import type { UserDocument } from '../users/schemas/user.schema';
import {
  assertCanSuspendAdmin,
  assertNoCircularCategory,
  assertSafeSettingKey,
  assertSellerEligibleForApproval,
  calculateCommissionPreview,
} from './admin-rules';
import type {
  CommissionPreviewDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateCommissionRuleDto,
  CreatePromotionDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdatePromotionDto,
  UpdateSettingDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @Optional() @InjectModel('User') private readonly userModel?: Model<UserDocument>,
    @Optional() @InjectModel('Session') private readonly sessionModel?: Model<SessionDocument>,
    @Optional() @InjectModel('Role') private readonly roleModel?: Model<RoleDocument>,
    @Optional() @InjectModel('Permission') private readonly permissionModel?: Model<PermissionDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
    @Optional() @InjectModel('SellerVerificationDoc') private readonly docModel?: Model<SellerKycDocument>,
    @Optional() @InjectModel('Product') private readonly productModel?: Model<ProductDocument>,
    @Optional() @InjectModel('SellerListing') private readonly listingModel?: Model<SellerListingDocument>,
    @Optional() @InjectModel('Category') private readonly categoryModel?: Model<CategoryDocument>,
    @Optional() @InjectModel('Brand') private readonly brandModel?: Model<BrandDocument>,
    @Optional() @InjectModel('Inventory') private readonly inventoryModel?: Model<InventoryDocument>,
    @Optional() @InjectModel('InventoryMovement') private readonly movementModel?: Model<InventoryMovementDocument>,
    @Optional() @InjectModel('CommissionRule') private readonly commissionModel?: Model<CommissionRuleDocument>,
    @Optional() @InjectModel('Setting') private readonly settingModel?: Model<SettingDocument>,
    @Optional() @InjectModel('FileAsset') private readonly fileAssetModel?: Model<FileAssetDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
    @Optional() private readonly storageService?: StorageService,
    @Optional() @InjectModel('ProductVariant') private readonly variantModel?: Model<ProductVariantDocument>,
    @Optional() @InjectModel('ProductRevision') private readonly revisionModel?: Model<ProductRevisionDocument>,
    @Optional() @InjectModel('Promotion') private readonly promotionModel?: Model<PromotionDocument>,
  ) {}

  private requireModels() {
    if (
      !this.userModel ||
      !this.sessionModel ||
      !this.roleModel ||
      !this.permissionModel ||
      !this.sellerModel ||
      !this.docModel ||
      !this.productModel ||
      !this.listingModel ||
      !this.categoryModel ||
      !this.brandModel ||
      !this.inventoryModel ||
      !this.movementModel ||
      !this.commissionModel ||
      !this.settingModel ||
      !this.fileAssetModel ||
      !this.auditModel ||
      !this.notificationModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      userModel: this.userModel,
      sessionModel: this.sessionModel,
      roleModel: this.roleModel,
      permissionModel: this.permissionModel,
      sellerModel: this.sellerModel,
      docModel: this.docModel,
      productModel: this.productModel,
      listingModel: this.listingModel,
      categoryModel: this.categoryModel,
      brandModel: this.brandModel,
      inventoryModel: this.inventoryModel,
      movementModel: this.movementModel,
      commissionModel: this.commissionModel,
      settingModel: this.settingModel,
      fileAssetModel: this.fileAssetModel,
      auditModel: this.auditModel,
      notificationModel: this.notificationModel,
    };
  }

  private async logAudit(
    actor: AuthContext,
    action: string,
    resourceType: string,
    resourceId: string,
    changeSummary: Record<string, unknown> = {},
  ) {
    const { auditModel } = this.requireModels();
    await auditModel.create({
      actorUserId: new Types.ObjectId(actor.userId),
      actorRole: actor.roles[0] ?? 'ADMIN',
      action,
      resourceType,
      resourceId,
      outcome: 'SUCCESS',
      changeSummary,
    });
  }

  async getDashboard() {
    const { userModel, sellerModel, productModel, listingModel, inventoryModel, fileAssetModel } = this.requireModels();
    const [
      totalCustomers,
      activeCustomers,
      suspendedCustomers,
      totalSellers,
      pendingSellers,
      approvedSellers,
      suspendedSellers,
      totalProducts,
      pendingProducts,
      approvedProducts,
      activeListings,
      lowStock,
      outOfStock,
      failedUploads,
    ] = await Promise.all([
      userModel.countDocuments({ roles: 'BUYER' }),
      userModel.countDocuments({ roles: 'BUYER', accountStatus: 'ACTIVE' }),
      userModel.countDocuments({ roles: 'BUYER', accountStatus: 'SUSPENDED' }),
      sellerModel.countDocuments(),
      sellerModel.countDocuments({ verificationStatus: { $in: ['PENDING', 'UNDER_REVIEW'] } }),
      sellerModel.countDocuments({ verificationStatus: 'APPROVED' }),
      sellerModel.countDocuments({ accountStatus: 'SUSPENDED' }),
      productModel.countDocuments(),
      productModel.countDocuments({ approvalStatus: 'PENDING_APPROVAL' }),
      productModel.countDocuments({ approvalStatus: 'APPROVED' }),
      listingModel.countDocuments({ listingStatus: 'ACTIVE' }),
      inventoryModel.countDocuments({ availableQuantity: { $gt: 0 }, $expr: { $lte: ['$availableQuantity', '$safetyStock'] } }),
      inventoryModel.countDocuments({ availableQuantity: 0 }),
      fileAssetModel.countDocuments({ status: 'FAILED' }),
    ]);

    return {
      customers: { total: totalCustomers, active: activeCustomers, suspended: suspendedCustomers },
      sellers: { total: totalSellers, pendingVerification: pendingSellers, approved: approvedSellers, suspended: suspendedSellers },
      catalogue: { totalProducts, pendingApproval: pendingProducts, approvedProducts, activeListings },
      inventory: { lowStock, outOfStock },
      storage: { failedUploads },
    };
  }

  async listUsers(params: { status?: string; search?: string; page: number; limit: number }) {
    const { userModel } = this.requireModels();
    const filter: Record<string, unknown> = {};
    if (params.status) filter.accountStatus = params.status;
    if (params.search?.trim()) filter.fullName = { $regex: escapeRegex(params.search), $options: 'i' };
    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [items, total] = await Promise.all([
      userModel.find(filter).select('fullName email roles accountStatus emailVerified deletionStatus lastLoginAt createdAt').sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      userModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async suspendUser(actor: AuthContext, userId: Types.ObjectId, reason: string) {
    const { userModel, sessionModel } = this.requireModels();
    const target = await userModel.findById(userId);
    if (!target) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'User not found.' });
    if (target.roles.includes('SUPER_ADMIN')) {
      const superAdmins = await userModel.countDocuments({ roles: 'SUPER_ADMIN', accountStatus: 'ACTIVE' });
      assertCanSuspendAdmin(target.roles, superAdmins);
    }
    const updated = await userModel.findByIdAndUpdate(userId, { $set: { accountStatus: 'SUSPENDED' } }, { new: true });
    await sessionModel.updateMany({ userId, status: 'ACTIVE' }, { $set: { status: 'REVOKED', revokedAt: new Date(), revocationReason: 'ADMIN_SUSPENDED' } });
    await this.logAudit(actor, 'CUSTOMER_SUSPENDED', 'users', userId.toString(), { reason });
    return updated;
  }

  async reactivateUser(actor: AuthContext, userId: Types.ObjectId, reason: string) {
    const { userModel } = this.requireModels();
    const updated = await userModel.findByIdAndUpdate(userId, { $set: { accountStatus: 'ACTIVE' } }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'User not found.' });
    await this.logAudit(actor, 'CUSTOMER_REACTIVATED', 'users', userId.toString(), { reason });
    return updated;
  }

  async listSellers(params: { verificationStatus?: string; accountStatus?: string; page: number; limit: number }) {
    const { sellerModel } = this.requireModels();
    const filter: Record<string, unknown> = {};
    if (params.verificationStatus) filter.verificationStatus = params.verificationStatus;
    if (params.accountStatus) filter.accountStatus = params.accountStatus;
    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [items, total] = await Promise.all([
      sellerModel.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      sellerModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async getSellerDocuments(sellerId: Types.ObjectId) {
    const { docModel } = this.requireModels();
    return docModel.find({ sellerId }).sort({ submittedAt: -1 });
  }

  async getSellerDocumentDownload(actor: AuthContext, sellerId: Types.ObjectId, documentId: Types.ObjectId) {
    const { docModel } = this.requireModels();
    if (!this.storageService) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.STORAGE_UNAVAILABLE,
        message: 'File storage service is unavailable.',
      });
    }
    const doc = await docModel.findOne({ _id: documentId, sellerId }).lean();
    if (!doc) {
      throw new NotFoundException({
        code: ERROR_CODES.FILE_NOT_FOUND,
        message: 'Seller verification document not found.',
      });
    }
    const { asset, stream } = await this.storageService.getPrivateStream(doc.fileAssetId as Types.ObjectId, actor);
    await this.logAudit(actor, 'SELLER_DOCUMENT_DOWNLOADED', 'seller_documents', documentId.toString(), {
      sellerId: sellerId.toString(),
      fileAssetId: doc.fileAssetId.toString(),
      documentType: doc.documentType,
    });
    return { asset, stream, originalFilename: doc.originalFilename };
  }

  async getSellerDetails(sellerId: Types.ObjectId) {
    const { sellerModel, docModel, productModel, listingModel } = this.requireModels();
    const seller = await sellerModel.findById(sellerId).lean();
    if (!seller) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    }

    const [documents, totalProducts, approvedProducts, totalListings, serviceability] = await Promise.all([
      docModel.find({ sellerId }).sort({ createdAt: -1 }).lean(),
      productModel.countDocuments({ createdBySellerId: sellerId }),
      productModel.countDocuments({ createdBySellerId: sellerId, approvalStatus: 'APPROVED' }),
      listingModel.countDocuments({ sellerId }),
      sellerModel.db.collection('seller_serviceability').find({ sellerId }).toArray(),
    ]);

    return {
      seller,
      documents,
      serviceability,
      metrics: {
        totalProducts,
        approvedProducts,
        totalListings,
      },
    };
  }

  async reviewSellerDocument(
    actor: AuthContext,
    sellerId: Types.ObjectId,
    documentId: Types.ObjectId,
    decision: 'APPROVED' | 'REJECTED',
    reason?: string,
  ) {
    const { docModel } = this.requireModels();
    const doc = await docModel.findOneAndUpdate(
      { _id: documentId, sellerId },
      { $set: { verificationStatus: decision, reviewedAt: new Date(), reviewedBy: new Types.ObjectId(actor.userId), ...(reason ? { rejectionReason: reason } : {}) } },
      { new: true },
    );
    if (!doc) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller document not found.' });
    await this.logAudit(actor, decision === 'APPROVED' ? 'SELLER_DOCUMENT_ACCEPTED' : 'SELLER_DOCUMENT_REJECTED', 'seller_documents', documentId.toString(), { sellerId: sellerId.toString(), reason });
    return doc;
  }

  async approveSeller(actor: AuthContext, sellerId: Types.ObjectId) {
    const { sellerModel, notificationModel } = this.requireModels();
    const seller = await sellerModel.findById(sellerId);
    if (!seller) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    assertSellerEligibleForApproval(seller.verificationStatus);
    const updated = await sellerModel.findOneAndUpdate(
      { _id: sellerId, verificationStatus: seller.verificationStatus },
      { $set: { verificationStatus: 'APPROVED' } },
      { new: true },
    );
    await notificationModel.create({
      recipientUserId: seller.ownerUserId,
      sellerId: seller._id,
      notificationType: 'SELLER_APPROVED',
      title: 'Seller Account Approved',
      message: 'Congratulations! Your Skinfinity Seller Centre account has been approved.',
      resourceType: 'sellers',
      resourceId: seller._id,
    });
    await this.logAudit(actor, 'SELLER_APPROVED', 'sellers', sellerId.toString());
    return updated;
  }

  async rejectSeller(actor: AuthContext, sellerId: Types.ObjectId, reason: string) {
    const { sellerModel, notificationModel } = this.requireModels();
    const seller = await sellerModel.findById(sellerId);
    if (!seller) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    assertSellerEligibleForApproval(seller.verificationStatus);
    const updated = await sellerModel.findOneAndUpdate(
      { _id: sellerId, verificationStatus: seller.verificationStatus },
      { $set: { verificationStatus: 'REJECTED', verificationNotes: reason } },
      { new: true },
    );
    await notificationModel.create({
      recipientUserId: seller.ownerUserId,
      sellerId: seller._id,
      notificationType: 'SELLER_REJECTED',
      title: 'Verification Needs Attention',
      message: `Your seller verification was rejected: ${reason}`,
      resourceType: 'sellers',
      resourceId: seller._id,
    });
    await this.logAudit(actor, 'SELLER_REJECTED', 'sellers', sellerId.toString(), { reason });
    return updated;
  }

  async setSellerAccountStatus(actor: AuthContext, sellerId: Types.ObjectId, status: 'SUSPENDED' | 'ACTIVE', reason: string) {
    const { sellerModel } = this.requireModels();
    const updated = await sellerModel.findByIdAndUpdate(sellerId, { $set: { accountStatus: status } }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    await this.logAudit(actor, status === 'SUSPENDED' ? 'SELLER_SUSPENDED' : 'SELLER_REACTIVATED', 'sellers', sellerId.toString(), { reason });
    return updated;
  }

  async listProducts(params: { status?: string; page: number; limit: number }) {
    const { productModel } = this.requireModels();
    const filter: Record<string, unknown> = {};
    if (params.status) filter.approvalStatus = params.status;
    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [items, total] = await Promise.all([
      productModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      productModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async getProductDetails(productId: Types.ObjectId) {
    const { productModel, categoryModel, brandModel, sellerModel, fileAssetModel, listingModel, inventoryModel } = this.requireModels();
    const product = await productModel.findById(productId).lean();
    if (!product) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });
    }
    const [category, brand, seller, variants, listings, revisions, imageAssets] = await Promise.all([
      categoryModel.findById(product.categoryId).select('name slug').lean(),
      product.brandId ? brandModel.findById(product.brandId).select('name slug').lean() : Promise.resolve(null),
      sellerModel
        .findById(product.createdBySellerId)
        .select('storeName businessName verificationStatus accountStatus')
        .lean(),
      this.variantModel ? this.variantModel.find({ productId }).sort({ createdAt: 1 }).lean() : Promise.resolve([]),
      listingModel.find({ productId }).sort({ createdAt: 1 }).lean(),
      this.revisionModel ? this.revisionModel.find({ productId }).sort({ createdAt: -1 }).lean() : Promise.resolve([]),
      product.imageAssetIds.length > 0
        ? fileAssetModel
            .find({ _id: { $in: product.imageAssetIds }, status: 'READY' })
            .select('originalFilename mimeType storedSize width height accessLevel category status')
            .lean()
        : Promise.resolve([]),
    ]);

    const listingIds = listings.map((l) => l._id);
    const inventories = listingIds.length
      ? await inventoryModel.find({ listingId: { $in: listingIds } }).select('listingId availableQuantity reservedQuantity safetyStock').lean()
      : [];
    const invMap = new Map(inventories.map((i) => [i.listingId.toString(), i]));

    const assetMap = new Map(imageAssets.map((a) => [a._id.toString(), a]));
    const orderedImages = product.imageAssetIds.map((id, index) => {
      const asset = assetMap.get(id.toString());
      return {
        id: id.toString(),
        isPrimary: index === 0,
        order: index,
        originalFilename: asset?.originalFilename ?? null,
        mimeType: asset?.mimeType ?? null,
        size: asset?.storedSize ?? null,
        width: asset?.width ?? null,
        height: asset?.height ?? null,
        accessLevel: asset?.accessLevel ?? null,
        status: asset?.status ?? 'MISSING',
      };
    });

    return {
      product,
      category,
      brand,
      seller,
      images: orderedImages,
      variants: variants.map((v) => ({
        id: v._id.toString(),
        variantCode: v.variantCode,
        size: v.size ?? null,
        colour: v.colour ?? null,
        weightOrVolume: v.weightOrVolume ?? null,
        attributes: v.attributes ?? {},
        imageAssetIds: (v.imageAssetIds ?? []).map((id) => id.toString()),
        isActive: v.isActive,
      })),
      listings: listings.map((l) => {
        const inv = invMap.get(l._id.toString());
        return {
          id: l._id.toString(),
          sellerId: l.sellerId.toString(),
          variantId: l.variantId?.toString() ?? null,
          sellerSku: l.sellerSku,
          sellingPricePaise: l.sellingPricePaise,
          mrpPaise: l.mrpPaise,
          listingStatus: l.listingStatus,
          availableQuantity: inv?.availableQuantity ?? 0,
          reservedQuantity: inv?.reservedQuantity ?? 0,
        };
      }),
      revisions,
    };
  }

  async getRevisionImageStream(actor: AuthContext, revisionId: Types.ObjectId, fileId: Types.ObjectId) {
    if (!this.revisionModel || !this.storageService) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.STORAGE_UNAVAILABLE, message: 'Revision image storage unavailable.' });
    }
    const rev = await this.revisionModel.findById(revisionId).lean();
    if (!rev) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Revision not found.' });
    }
    const allowed = new Set<string>([
      ...(rev.baseSnapshot?.imageAssetIds ?? []),
      ...(rev.proposedChanges?.imageAssetIds ?? []),
      ...(rev.baseSnapshot?.variants ?? []).flatMap((v) => v.imageAssetIds ?? []),
      ...(rev.proposedChanges?.variants ?? []).flatMap((v) => v.imageAssetIds ?? []),
    ]);
    if (!allowed.has(fileId.toString())) {
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'Image does not belong to this revision.' });
    }
    const { asset, stream } = await this.storageService.getPrivateStream(fileId, actor);
    if (!IMAGE_CATEGORIES.includes(asset.category)) {
      stream.destroy?.();
      throw new NotFoundException({ code: ERROR_CODES.FILE_NOT_FOUND, message: 'Only product images can be previewed through this endpoint.' });
    }
    return { asset, stream };
  }

  async approveProductRevision(actor: AuthContext, revisionId: Types.ObjectId) {
    if (!this.revisionModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Revision model unavailable.' });
    }
    const { productModel, fileAssetModel } = this.requireModels();
    const rev = await this.revisionModel.findById(revisionId);
    if (!rev) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Revision not found.' });
    const product = await productModel.findById(rev.productId).lean();
    if (!product) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Associated product not found.' });

    const expectedVersion = rev.baseCatalogueVersion ?? 1;
    const currentVersion = product.catalogueVersion ?? 1;
    if (expectedVersion !== currentVersion) {
      throw new BadRequestException({
        code: ERROR_CODES.CONFLICT,
        message: 'This revision is based on an older approved catalogue version. Please reject and ask the seller to resubmit.',
      });
    }

    const existingVariants = this.variantModel
      ? await this.variantModel.find({ productId: rev.productId }).lean()
      : [];

    const existingImageSet = new Set<string>([
      ...(product.imageAssetIds ?? []).map((id) => id.toString()),
      ...existingVariants.flatMap((v) => (v.imageAssetIds ?? []).map((id) => id.toString())),
    ]);

    const proposed = rev.proposedChanges ?? {};
    const allProposedImageIds = new Set<string>();
    let validatedProductImageIds: Types.ObjectId[] | undefined;
    if (proposed.imageAssetIds !== undefined) {
      validatedProductImageIds = proposed.imageAssetIds.map((id) => new Types.ObjectId(id));
      for (const id of validatedProductImageIds) allProposedImageIds.add(id.toString());
    }
    if (proposed.variants !== undefined) {
      for (const pv of proposed.variants) {
        for (const imgId of pv.imageAssetIds ?? []) {
          allProposedImageIds.add(imgId);
        }
      }
    }

    // Pre-claim image validation: category, READY status, and ownership for BOTH product & variant images.
    const previousAccessLevels = new Map<string, string>();
    if (allProposedImageIds.size > 0) {
      const oids = Array.from(allProposedImageIds).map((id) => new Types.ObjectId(id));
      const assets = await fileAssetModel.find({ _id: { $in: oids } }).lean();
      if (assets.length !== oids.length) {
        throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'One or more proposed images could not be found.' });
      }
      for (const asset of assets) {
        if (asset.status !== 'READY' || !IMAGE_CATEGORIES.includes(asset.category)) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: 'Proposed revision images must be ready product images (private documents are forbidden).',
          });
        }
        const assetIdStr = asset._id.toString();
        const isExistingOnProduct = existingImageSet.has(assetIdStr);
        const isOwnedByRequester = asset.sellerId && asset.sellerId.toString() === rev.requestedBySellerId.toString();
        if (!isExistingOnProduct && !isOwnedByRequester) {
          throw new BadRequestException({
            code: ERROR_CODES.FORBIDDEN,
            message: 'Cross-seller or unauthorized image reference detected in revision.',
          });
        }
        previousAccessLevels.set(assetIdStr, asset.accessLevel);
      }
    }

    // Step 1: Atomic intermediate claim (PENDING_APPROVAL -> APPROVING). Never exposes APPROVED until complete.
    const claimed = await this.revisionModel.findOneAndUpdate(
      { _id: revisionId, status: 'PENDING_APPROVAL' },
      { $set: { status: 'APPROVING', reviewedBy: new Types.ObjectId(actor.userId), reviewedAt: new Date() } },
      { new: true },
    );
    if (!claimed) {
      throw new BadRequestException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: 'Revision is already being reviewed or was reviewed by another administrator.' });
    }

    const promotedImageIds: Types.ObjectId[] = [];
    const createdVariantIds: Types.ObjectId[] = [];
    const modifiedVariantSnapshots: Array<{ _id: Types.ObjectId; doc: Record<string, unknown> }> = [];
    let productUpdated = false;

    try {
      // Step 2: Publish newly added image assets (recording prior visibility for compensation).
      const toPromote = Array.from(previousAccessLevels.entries())
        .filter(([, level]) => level !== 'PUBLIC')
        .map(([id]) => new Types.ObjectId(id));
      if (toPromote.length > 0) {
        await fileAssetModel.updateMany(
          { _id: { $in: toPromote }, status: 'READY', category: { $in: IMAGE_CATEGORIES } },
          { $set: { accessLevel: 'PUBLIC' } },
        );
        promotedImageIds.push(...toPromote);
      }

      // Step 3: Apply safe variant changes (never delete referenced variants; deactivate via isActive: false).
      if (proposed.variants !== undefined && this.variantModel) {
        const byId = new Map(existingVariants.map((v) => [v._id.toString(), v]));
        const byCode = new Map(existingVariants.map((v) => [v.variantCode.toUpperCase(), v]));
        for (const pv of proposed.variants) {
          const code = pv.variantCode.trim().toUpperCase();
          const match = (pv.variantId ? byId.get(pv.variantId) : undefined) ?? byCode.get(code);
          const varImgs = (pv.imageAssetIds ?? []).map((id) => new Types.ObjectId(id));
          if (match) {
            modifiedVariantSnapshots.push({
              _id: match._id,
              doc: {
                variantCode: match.variantCode,
                size: match.size,
                colour: match.colour,
                weightOrVolume: match.weightOrVolume,
                attributes: match.attributes ?? {},
                imageAssetIds: match.imageAssetIds ?? [],
                isActive: match.isActive !== false,
              },
            });
            await this.variantModel.updateOne(
              { _id: match._id },
              {
                $set: {
                  size: pv.size,
                  colour: pv.colour,
                  weightOrVolume: pv.weightOrVolume,
                  attributes: pv.attributes ?? {},
                  imageAssetIds: varImgs,
                  isActive: pv.isActive !== false,
                },
              },
            );
          } else {
            const safeAttrs: Record<string, string | number> = {};
            for (const [k, val] of Object.entries(pv.attributes ?? {})) {
              safeAttrs[k] = typeof val === 'boolean' ? String(val) : val;
            }
            const inserted = await this.variantModel.create({
              productId: rev.productId,
              variantCode: code,
              size: pv.size,
              colour: pv.colour,
              weightOrVolume: pv.weightOrVolume,
              attributes: safeAttrs,
              imageAssetIds: varImgs,
              isActive: pv.isActive !== false,
            });
            createdVariantIds.push(inserted._id);
          }
        }
      }

      // Step 4: Optimistic concurrency update on Product (+1 catalogueVersion).
      const update: Record<string, unknown> = {};
      const unset: Record<string, 1> = {};
      if (proposed.name !== undefined) update.name = proposed.name;
      if (proposed.shortDescription !== undefined) update.shortDescription = proposed.shortDescription;
      if (proposed.description !== undefined) update.description = proposed.description;
      if (proposed.categoryId !== undefined) update.categoryId = new Types.ObjectId(proposed.categoryId);
      if (proposed.brandId !== undefined) {
        if (proposed.brandId) update.brandId = new Types.ObjectId(proposed.brandId);
        else unset.brandId = 1;
      }
      if (proposed.attributes !== undefined) update.attributes = proposed.attributes;
      if (proposed.seoTitle !== undefined) update.seoTitle = proposed.seoTitle;
      if (proposed.seoDescription !== undefined) update.seoDescription = proposed.seoDescription;
      if (validatedProductImageIds !== undefined) update.imageAssetIds = validatedProductImageIds;

      const updateDoc: Record<string, unknown> = { $inc: { catalogueVersion: 1 } };
      if (Object.keys(update).length) updateDoc.$set = update;
      if (Object.keys(unset).length) updateDoc.$unset = unset;

      const versionFilter =
        expectedVersion === 1
          ? { $or: [{ catalogueVersion: 1 }, { catalogueVersion: { $exists: false } }] }
          : { catalogueVersion: expectedVersion };
      const updatedProd = await productModel.findOneAndUpdate(
        { _id: rev.productId, ...versionFilter },
        updateDoc,
        { new: true },
      );
      if (!updatedProd) {
        throw new BadRequestException({
          code: ERROR_CODES.CONFLICT,
          message: 'Product catalogue version changed concurrently. Approval aborted safely.',
        });
      }
      productUpdated = true;

      // Step 5: Finalize APPROVING -> APPROVED only after all mutations succeeded.
      const finalized = await this.revisionModel.findOneAndUpdate(
        { _id: revisionId, status: 'APPROVING' },
        { $set: { status: 'APPROVED' } },
        { new: true },
      );
      await this.logAudit(actor, 'PRODUCT_REVISION_APPROVED', 'product_revisions', revisionId.toString(), {
        productId: rev.productId.toString(),
        newCatalogueVersion: updatedProd.catalogueVersion ?? expectedVersion + 1,
        variantsUpdated: modifiedVariantSnapshots.length,
        variantsAdded: createdVariantIds.length,
      });
      return finalized;
    } catch (err) {
      // Full compensation: restore product, variants, image visibility, and revision state.
      if (productUpdated) {
        await productModel.updateOne(
          { _id: rev.productId },
          {
            $set: {
              name: product.name,
              shortDescription: product.shortDescription,
              description: product.description,
              categoryId: product.categoryId,
              ...(product.brandId ? { brandId: product.brandId } : {}),
              attributes: product.attributes ?? {},
              imageAssetIds: product.imageAssetIds ?? [],
              seoTitle: product.seoTitle,
              seoDescription: product.seoDescription,
              catalogueVersion: currentVersion,
            },
            ...(product.brandId ? {} : { $unset: { brandId: 1 } }),
          },
        ).catch(() => undefined);
      }
      if (this.variantModel) {
        for (const snap of modifiedVariantSnapshots) {
          await this.variantModel.updateOne({ _id: snap._id }, { $set: snap.doc }).catch(() => undefined);
        }
        if (createdVariantIds.length > 0) {
          await this.variantModel.deleteMany({ _id: { $in: createdVariantIds } }).catch(() => undefined);
        }
      }
      for (const id of promotedImageIds) {
        const prevLevel = previousAccessLevels.get(id.toString()) ?? 'PRIVATE';
        await fileAssetModel.updateOne({ _id: id }, { $set: { accessLevel: prevLevel } }).catch(() => undefined);
      }
      await this.revisionModel.updateOne(
        { _id: revisionId, status: 'APPROVING' },
        { $set: { status: 'PENDING_APPROVAL' }, $unset: { reviewedBy: 1, reviewedAt: 1 } },
      ).catch(() => undefined);
      throw err;
    }
  }

  async rejectProductRevision(actor: AuthContext, revisionId: Types.ObjectId, reason: string) {
    const cleanReason = (reason ?? '').trim();
    if (!cleanReason || cleanReason.length < 3 || ['null', 'undefined'].includes(cleanReason.toLowerCase())) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'A meaningful rejection reason (at least 3 characters) is required.',
      });
    }
    if (!this.revisionModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Revision model unavailable.' });
    }
    const updatedRev = await this.revisionModel.findOneAndUpdate(
      { _id: revisionId, status: 'PENDING_APPROVAL' },
      { $set: { status: 'REJECTED', rejectionReason: cleanReason, reviewedBy: new Types.ObjectId(actor.userId), reviewedAt: new Date() } },
      { new: true },
    );
    if (!updatedRev) {
      throw new BadRequestException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: 'Revision not found or not pending approval.' });
    }
    await this.logAudit(actor, 'PRODUCT_REVISION_REJECTED', 'product_revisions', revisionId.toString(), { reason: cleanReason });
    return updatedRev;
  }

  async getStorageUsage() {
    if (!this.storageService) throw new ServiceUnavailableException({ code: ERROR_CODES.STORAGE_UNAVAILABLE, message: 'Storage service unavailable.' });
    return this.storageService.getAdminUsageReport();
  }

  async listStorageFiles(page = 1, limit = 20) {
    if (!this.storageService) throw new ServiceUnavailableException({ code: ERROR_CODES.STORAGE_UNAVAILABLE, message: 'Storage service unavailable.' });
    return this.storageService.listAdminFiles(page, limit);
  }

  async cleanupStorageOrphans(options?: { olderThanHours?: number; dryRun?: boolean; limit?: number }) {
    if (!this.storageService) throw new ServiceUnavailableException({ code: ERROR_CODES.STORAGE_UNAVAILABLE, message: 'Storage service unavailable.' });
    return this.storageService.cleanupUnreferencedUploads(options);
  }

  async getProductImageStream(actor: AuthContext, productId: Types.ObjectId, fileId: Types.ObjectId) {
    const { productModel } = this.requireModels();
    if (!this.storageService) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.STORAGE_UNAVAILABLE,
        message: 'File storage service is unavailable.',
      });
    }
    const product = await productModel.findById(productId).select('imageAssetIds').lean();
    if (!product) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });
    }
    const belongsToProduct = (product.imageAssetIds ?? []).some((id) => id.toString() === fileId.toString());
    if (!belongsToProduct) {
      throw new NotFoundException({
        code: ERROR_CODES.FILE_NOT_FOUND,
        message: 'Requested image does not belong to this product.',
      });
    }
    return this.storageService.getPrivateStream(fileId, actor);
  }

  async approveProduct(actor: AuthContext, productId: Types.ObjectId) {
    const { productModel, fileAssetModel } = this.requireModels();
    const product = await productModel.findById(productId);
    if (!product) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });
    if (product.approvalStatus !== 'PENDING_APPROVAL') {
      throw new BadRequestException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: 'Only PENDING_APPROVAL products can be approved.' });
    }
    const updated = await productModel.findOneAndUpdate(
      { _id: productId, approvalStatus: 'PENDING_APPROVAL' },
      { $set: { approvalStatus: 'APPROVED', approvedBy: new Types.ObjectId(actor.userId), approvedAt: new Date() } },
      { new: true },
    );
    const allImgIds = [...(product.imageAssetIds ?? [])];
    if (this.variantModel) {
      const variants = await this.variantModel.find({ productId }).select('imageAssetIds').lean();
      for (const v of variants) {
        if (v.imageAssetIds?.length) allImgIds.push(...v.imageAssetIds);
      }
    }
    if (allImgIds.length > 0) {
      await fileAssetModel.updateMany(
        { _id: { $in: allImgIds }, status: 'READY' },
        { $set: { accessLevel: 'PUBLIC' } },
      );
    }
    await this.logAudit(actor, 'PRODUCT_APPROVED', 'products', productId.toString());
    return updated;
  }

  async rejectProduct(actor: AuthContext, productId: Types.ObjectId, reason: string) {
    const cleanReason = (reason ?? '').trim();
    if (!cleanReason || cleanReason.length < 3 || ['null', 'undefined'].includes(cleanReason.toLowerCase())) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'A meaningful rejection reason (at least 3 characters) is required.',
      });
    }
    const { productModel } = this.requireModels();
    const updated = await productModel.findOneAndUpdate(
      { _id: productId, approvalStatus: 'PENDING_APPROVAL' },
      { $set: { approvalStatus: 'REJECTED', rejectionReason: cleanReason } },
      { new: true },
    );
    if (!updated) throw new BadRequestException({ code: ERROR_CODES.INVALID_STATE_TRANSITION, message: 'Product not found or not pending approval.' });
    await this.logAudit(actor, 'PRODUCT_REJECTED', 'products', productId.toString(), { reason: cleanReason });
    return updated;
  }

  async archiveProduct(actor: AuthContext, productId: Types.ObjectId, reason: string) {
    const { productModel } = this.requireModels();
    const updated = await productModel.findByIdAndUpdate(productId, { $set: { approvalStatus: 'ARCHIVED' } }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });
    await this.logAudit(actor, 'PRODUCT_ARCHIVED', 'products', productId.toString(), { reason });
    return updated;
  }

  async listListings(page = 1, limit = 20) {
    const { listingModel } = this.requireModels();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [items, total] = await Promise.all([
      listingModel.find().sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      listingModel.countDocuments(),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async setListingModeration(actor: AuthContext, listingId: Types.ObjectId, status: 'SUSPENDED' | 'ACTIVE', reason: string) {
    const { listingModel } = this.requireModels();
    const updated = await listingModel.findByIdAndUpdate(listingId, { $set: { listingStatus: status } }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Listing not found.' });
    await this.logAudit(actor, status === 'SUSPENDED' ? 'LISTING_SUSPENDED' : 'LISTING_RESTORED', 'seller_listings', listingId.toString(), { reason });
    return updated;
  }

  async listCategories() {
    const { categoryModel } = this.requireModels();
    return categoryModel.find().sort({ displayOrder: 1, name: 1 });
  }

  async createCategory(actor: AuthContext, dto: CreateCategoryDto) {
    const { categoryModel } = this.requireModels();
    const slug = dto.slug.trim().toLowerCase();
    const pathSlugs = [slug];
    if (dto.parentCategoryId) {
      const parent = await categoryModel.findById(dto.parentCategoryId);
      if (!parent) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Parent category not found.' });
      pathSlugs.unshift(...parent.pathSlugs);
    }
    const created = await categoryModel.create({
      name: dto.name.trim(),
      slug,
      description: dto.description?.trim(),
      parentCategoryId: dto.parentCategoryId ? new Types.ObjectId(dto.parentCategoryId) : null,
      pathSlugs,
      displayOrder: dto.displayOrder ?? 0,
      isActive: true,
    });
    await this.logAudit(actor, 'CATEGORY_CREATED', 'categories', created._id.toString());
    return created;
  }

  async updateCategory(actor: AuthContext, categoryId: Types.ObjectId, dto: UpdateCategoryDto) {
    const { categoryModel } = this.requireModels();
    if (dto.parentCategoryId) {
      const parent = await categoryModel.findById(dto.parentCategoryId);
      if (!parent) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Parent category not found.' });
      assertNoCircularCategory(categoryId.toString(), dto.parentCategoryId, parent.pathSlugs);
    }
    const updated = await categoryModel.findByIdAndUpdate(categoryId, { $set: dto }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Category not found.' });
    await this.logAudit(actor, 'CATEGORY_UPDATED', 'categories', categoryId.toString());
    return updated;
  }

  async deleteCategory(actor: AuthContext, categoryId: Types.ObjectId) {
    const { categoryModel, productModel } = this.requireModels();
    const usedCount = await productModel.countDocuments({ categoryId });
    if (usedCount > 0) {
      throw new BadRequestException({ code: ERROR_CODES.FILE_IN_USE, message: 'Cannot delete a category referenced by products. Deactivate it instead.' });
    }
    const res = await categoryModel.deleteOne({ _id: categoryId });
    if (res.deletedCount === 0) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Category not found.' });
    await this.logAudit(actor, 'CATEGORY_DEACTIVATED', 'categories', categoryId.toString());
    return { deleted: true };
  }

  async listBrands() {
    const { brandModel } = this.requireModels();
    return brandModel.find().sort({ name: 1 });
  }

  async createBrand(actor: AuthContext, dto: CreateBrandDto) {
    const { brandModel } = this.requireModels();
    const created = await brandModel.create({
      name: dto.name.trim(),
      normalizedName: dto.name.trim().toLowerCase(),
      slug: dto.slug.trim().toLowerCase(),
      description: dto.description?.trim(),
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    await this.logAudit(actor, 'BRAND_CREATED', 'brands', created._id.toString());
    return created;
  }

  async updateBrand(actor: AuthContext, brandId: Types.ObjectId, dto: UpdateBrandDto) {
    const { brandModel } = this.requireModels();
    const update: Record<string, unknown> = { ...dto };
    if (dto.name) update.normalizedName = dto.name.trim().toLowerCase();
    const updated = await brandModel.findByIdAndUpdate(brandId, { $set: update }, { new: true });
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Brand not found.' });
    await this.logAudit(actor, 'BRAND_UPDATED', 'brands', brandId.toString());
    return updated;
  }

  async listInventory(status?: string, page = 1, limit = 20) {
    const { inventoryModel } = this.requireModels();
    const filter: Record<string, unknown> = {};
    if (status === 'out-of-stock') filter.availableQuantity = 0;
    if (status === 'low-stock') {
      filter.availableQuantity = { $gt: 0 };
      filter.$expr = { $lte: ['$availableQuantity', '$safetyStock'] };
    }
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [items, total] = await Promise.all([
      inventoryModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      inventoryModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async listCommissionRules() {
    const { commissionModel } = this.requireModels();
    return commissionModel.find().sort({ priority: 1, createdAt: -1 });
  }

  async createCommissionRule(actor: AuthContext, dto: CreateCommissionRuleDto) {
    const { commissionModel } = this.requireModels();
    const created = await commissionModel.create({
      ...dto,
      sellerId: dto.sellerId ? new Types.ObjectId(dto.sellerId) : null,
      categoryId: dto.categoryId ? new Types.ObjectId(dto.categoryId) : null,
      effectiveFrom: new Date(dto.effectiveFrom),
      effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : undefined,
      isActive: true,
    });
    await this.logAudit(actor, 'COMMISSION_RULE_CREATED', 'commission_rules', created._id.toString());
    return created;
  }

  previewCommission(dto: CommissionPreviewDto) {
    return calculateCommissionPreview(dto);
  }

  async listSettings() {
    const { settingModel } = this.requireModels();
    return settingModel.find().sort({ category: 1, key: 1 });
  }

  async updateSetting(actor: AuthContext, key: string, dto: UpdateSettingDto) {
    assertSafeSettingKey(key);
    const { settingModel } = this.requireModels();
    const updated = await settingModel.findOneAndUpdate(
      { key: key.trim().toLowerCase() },
      { $set: { value: dto.value, ...(dto.description ? { description: dto.description } : {}), updatedBy: new Types.ObjectId(actor.userId) } },
      { new: true, upsert: false },
    );
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Setting key not found.' });
    await this.logAudit(actor, 'MARKETPLACE_SETTINGS_UPDATED', 'settings', key);
    return updated;
  }

  async listAdministrators() {
    const { userModel } = this.requireModels();
    return userModel
      .find({ roles: { $in: ADMIN_ROLES } })
      .select('fullName email roles accountStatus mfaEnabled lastLoginAt createdAt')
      .sort({ createdAt: -1 });
  }

  async listRoles() {
    const { roleModel } = this.requireModels();
    return roleModel.find().sort({ code: 1 });
  }

  async listPermissions() {
    const { permissionModel } = this.requireModels();
    return permissionModel.find().sort({ code: 1 });
  }

  async listAuditLogs(page = 1, limit = 30) {
    const { auditModel } = this.requireModels();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [items, total] = await Promise.all([
      auditModel.find().sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      auditModel.countDocuments(),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async listPromotions() {
    if (!this.promotionModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Promotions model unavailable.' });
    }
    return this.promotionModel.find().sort({ displayOrder: 1, createdAt: -1 }).lean();
  }

  async createPromotion(actor: AuthContext, dto: CreatePromotionDto) {
    if (!this.promotionModel || !this.fileAssetModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Promotions model unavailable.' });
    }
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'End date must be after start date.' });
    }
    let bannerImageAssetId: Types.ObjectId | null = null;
    if (dto.bannerImageAssetId) {
      const asset = await this.fileAssetModel.findById(new Types.ObjectId(dto.bannerImageAssetId));
      if (!asset || asset.status !== 'READY' || !IMAGE_CATEGORIES.includes(asset.category)) {
        throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Banner image must be a ready public image upload (private documents are not allowed).' });
      }
      bannerImageAssetId = asset._id;
      if (dto.isActive !== false && asset.accessLevel !== 'PUBLIC') {
        await this.fileAssetModel.updateOne({ _id: asset._id }, { $set: { accessLevel: 'PUBLIC' } });
      }
    }
    const created = await this.promotionModel.create({
      name: dto.name.trim(),
      description: dto.description?.trim(),
      promotionType: dto.promotionType,
      bannerImageAssetId,
      ctaLabel: dto.ctaLabel?.trim() || 'Shop Now',
      displayOrder: dto.displayOrder ?? 0,
      eligibleCategoryIds: (dto.eligibleCategoryIds ?? []).map((id) => new Types.ObjectId(id)),
      eligibleProductIds: (dto.eligibleProductIds ?? []).map((id) => new Types.ObjectId(id)),
      startsAt,
      endsAt,
      isActive: dto.isActive ?? true,
    });
    await this.logAudit(actor, 'PROMOTION_CREATED', 'promotions', created._id.toString());
    return created;
  }

  async updatePromotion(actor: AuthContext, id: Types.ObjectId, dto: UpdatePromotionDto) {
    if (!this.promotionModel || !this.fileAssetModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Promotions model unavailable.' });
    }
    const existing = await this.promotionModel.findById(id);
    if (!existing) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Banner/promotion not found.' });
    }
    const nextStarts = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const nextEnds = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    if (nextEnds <= nextStarts) {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'End date must be after start date.' });
    }
    const set: Record<string, unknown> = { startsAt: nextStarts, endsAt: nextEnds };
    if (dto.name !== undefined) set.name = dto.name.trim();
    if (dto.description !== undefined) set.description = dto.description.trim();
    if (dto.promotionType !== undefined) set.promotionType = dto.promotionType;
    if (dto.ctaLabel !== undefined) set.ctaLabel = dto.ctaLabel.trim();
    if (dto.displayOrder !== undefined) set.displayOrder = dto.displayOrder;
    if (dto.isActive !== undefined) set.isActive = dto.isActive;
    if (dto.eligibleCategoryIds !== undefined) set.eligibleCategoryIds = dto.eligibleCategoryIds.map((x) => new Types.ObjectId(x));
    if (dto.eligibleProductIds !== undefined) set.eligibleProductIds = dto.eligibleProductIds.map((x) => new Types.ObjectId(x));
    if (dto.bannerImageAssetId !== undefined) {
      if (dto.bannerImageAssetId === null) {
        set.bannerImageAssetId = null;
      } else {
        const asset = await this.fileAssetModel.findById(new Types.ObjectId(dto.bannerImageAssetId));
        if (!asset || asset.status !== 'READY' || !IMAGE_CATEGORIES.includes(asset.category)) {
          throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Banner image must be a ready public image upload (private documents are not allowed).' });
        }
        set.bannerImageAssetId = asset._id;
        if ((dto.isActive ?? existing.isActive) && asset.accessLevel !== 'PUBLIC') {
          await this.fileAssetModel.updateOne({ _id: asset._id }, { $set: { accessLevel: 'PUBLIC' } });
        }
      }
    }
    const updated = await this.promotionModel.findByIdAndUpdate(id, { $set: set }, { new: true });
    await this.logAudit(actor, 'PROMOTION_UPDATED', 'promotions', id.toString());
    return updated;
  }

  async deletePromotion(actor: AuthContext, id: Types.ObjectId) {
    if (!this.promotionModel) {
      throw new ServiceUnavailableException({ code: ERROR_CODES.DATABASE_UNAVAILABLE, message: 'Promotions model unavailable.' });
    }
    const deleted = await this.promotionModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Banner/promotion not found.' });
    }
    await this.logAudit(actor, 'PROMOTION_DELETED', 'promotions', id.toString());
    return { deleted: true };
  }
}
