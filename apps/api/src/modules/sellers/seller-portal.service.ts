import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import type { BrandDocument } from '../catalog/schemas/brand.schema';
import type { CategoryDocument } from '../catalog/schemas/category.schema';
import type { ProductDocument } from '../catalog/schemas/product.schema';
import type { ProductVariantDocument } from '../catalog/schemas/product-variant.schema';
import type { SellerListingDocument } from '../catalog/schemas/seller-listing.schema';
import type { InventoryDocument } from '../inventory/schemas/inventory.schema';
import type { InventoryMovementDocument } from '../inventory/schemas/inventory-movement.schema';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import type { FileAssetDocument } from '../storage/schemas/file-asset.schema';
import type { SellerMembershipDocument } from '../users/schemas/seller-membership.schema';
import type {
  AdjustInventoryDto,
  CreateListingDto,
  CreateProductDto,
  CreateVariantDto,
  LinkSellerDocumentDto,
  UpdateInventorySettingsDto,
  UpdateListingDto,
  UpdateProductDto,
  UpdateSellerProfileDto,
  UpdateStaffRoleDto,
  UpsertServiceabilityDto,
} from './dto/seller-portal.dto';
import type { SellerKycDocument } from './schemas/seller-document.schema';
import type { SellerDocument } from './schemas/seller.schema';
import type { SellerServiceabilityDocument } from './schemas/seller-serviceability.schema';
import type { SellerRequestContext } from './seller-context.guard';
import {
  assertCanRemoveOwner,
  assertListingActivatable,
  assertProductSubmittable,
  assertValidListingPricing,
  assertValidProductImageIds,
  slugifyProductName,
} from './seller-rules';

@Injectable()
export class SellerPortalService {
  constructor(
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
    @Optional() @InjectModel('SellerVerificationDoc') private readonly docModel?: Model<SellerKycDocument>,
    @Optional() @InjectModel('SellerServiceability') private readonly serviceabilityModel?: Model<SellerServiceabilityDocument>,
    @Optional() @InjectModel('SellerMembership') private readonly membershipModel?: Model<SellerMembershipDocument>,
    @Optional() @InjectModel('Category') private readonly categoryModel?: Model<CategoryDocument>,
    @Optional() @InjectModel('Brand') private readonly brandModel?: Model<BrandDocument>,
    @Optional() @InjectModel('Product') private readonly productModel?: Model<ProductDocument>,
    @Optional() @InjectModel('ProductVariant') private readonly variantModel?: Model<ProductVariantDocument>,
    @Optional() @InjectModel('SellerListing') private readonly listingModel?: Model<SellerListingDocument>,
    @Optional() @InjectModel('Inventory') private readonly inventoryModel?: Model<InventoryDocument>,
    @Optional() @InjectModel('InventoryMovement') private readonly movementModel?: Model<InventoryMovementDocument>,
    @Optional() @InjectModel('FileAsset') private readonly fileAssetModel?: Model<FileAssetDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
  ) {}

  private requireModels() {
    if (
      !this.sellerModel ||
      !this.docModel ||
      !this.serviceabilityModel ||
      !this.membershipModel ||
      !this.categoryModel ||
      !this.brandModel ||
      !this.productModel ||
      !this.variantModel ||
      !this.listingModel ||
      !this.inventoryModel ||
      !this.movementModel ||
      !this.fileAssetModel ||
      !this.notificationModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      sellerModel: this.sellerModel,
      docModel: this.docModel,
      serviceabilityModel: this.serviceabilityModel,
      membershipModel: this.membershipModel,
      categoryModel: this.categoryModel,
      brandModel: this.brandModel,
      productModel: this.productModel,
      variantModel: this.variantModel,
      listingModel: this.listingModel,
      inventoryModel: this.inventoryModel,
      movementModel: this.movementModel,
      fileAssetModel: this.fileAssetModel,
      notificationModel: this.notificationModel,
    };
  }

  private async assertOwnedReadyFile(
    fileAssetId: string,
    ctx: SellerRequestContext,
  ): Promise<Types.ObjectId> {
    const { fileAssetModel } = this.requireModels();
    const asset = await fileAssetModel.findById(fileAssetId);
    if (!asset || asset.status !== 'READY') {
      throw new BadRequestException({
        code: ERROR_CODES.FILE_NOT_READY,
        message: 'Referenced file does not exist or is not ready.',
      });
    }
    const ownsByUser = asset.ownerUserId.toString() === ctx.userId;
    const ownsBySeller = asset.sellerId?.toString() === ctx.sellerId;
    if (!ownsByUser && !ownsBySeller) {
      throw new ForbiddenException({
        code: ERROR_CODES.FILE_ACCESS_DENIED,
        message: 'You cannot attach a file that belongs to another account.',
      });
    }
    return asset._id;
  }

  async getProfile(ctx: SellerRequestContext) {
    const { sellerModel } = this.requireModels();
    const seller = await sellerModel.findById(ctx.sellerId);
    if (!seller) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    }
    return seller;
  }

  async updateProfile(ctx: SellerRequestContext, dto: UpdateSellerProfileDto) {
    const { sellerModel } = this.requireModels();
    const update: Record<string, unknown> = {};
    if (dto.businessName !== undefined) update.businessName = dto.businessName.trim();
    if (dto.storeName !== undefined) update.storeName = dto.storeName.trim();
    if (dto.description !== undefined) update.description = dto.description.trim();
    if (dto.contactEmail !== undefined) update.contactEmail = dto.contactEmail.trim();
    if (dto.contactPhone !== undefined) update.contactPhone = dto.contactPhone.trim();
    if (dto.businessAddress !== undefined) update.businessAddress = dto.businessAddress;
    if (dto.logoAssetId) update.logoAssetId = await this.assertOwnedReadyFile(dto.logoAssetId, ctx);
    if (dto.bannerAssetId) update.bannerAssetId = await this.assertOwnedReadyFile(dto.bannerAssetId, ctx);

    return sellerModel.findByIdAndUpdate(ctx.sellerId, { $set: update }, { new: true });
  }

  async submitOnboarding(ctx: SellerRequestContext) {
    const { sellerModel, docModel, notificationModel } = this.requireModels();
    const seller = await sellerModel.findById(ctx.sellerId);
    if (!seller) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller not found.' });
    }
    if (seller.verificationStatus === 'APPROVED') {
      throw new ConflictException({ code: ERROR_CODES.CONFLICT, message: 'Seller is already approved.' });
    }
    const docsCount = await docModel.countDocuments({ sellerId: seller._id });
    if (docsCount === 0) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Upload at least one verification document before submitting.',
      });
    }
    const updated = await sellerModel.findByIdAndUpdate(
      seller._id,
      { $set: { verificationStatus: 'PENDING' } },
      { new: true },
    );
    await notificationModel.create({
      recipientUserId: new Types.ObjectId(ctx.userId),
      sellerId: seller._id,
      notificationType: 'VERIFICATION_SUBMITTED',
      title: 'Verification Submitted',
      message: 'Your seller onboarding submission is now pending administrator review.',
      resourceType: 'sellers',
      resourceId: seller._id,
    });
    return updated;
  }

  async listDocuments(ctx: SellerRequestContext) {
    const { docModel } = this.requireModels();
    return docModel.find({ sellerId: new Types.ObjectId(ctx.sellerId) }).sort({ submittedAt: -1 });
  }

  async linkDocument(ctx: SellerRequestContext, dto: LinkSellerDocumentDto) {
    const { docModel } = this.requireModels();
    const assetId = await this.assertOwnedReadyFile(dto.fileAssetId, ctx);
    return docModel.create({
      sellerId: new Types.ObjectId(ctx.sellerId),
      documentType: dto.documentType,
      fileAssetId: assetId,
      originalFilename: dto.originalFilename.trim(),
      verificationStatus: 'PENDING',
      submittedAt: new Date(),
    });
  }

  async getDashboard(ctx: SellerRequestContext) {
    const { productModel, listingModel, inventoryModel, sellerModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);

    const [
      seller,
      totalProducts,
      draftProducts,
      pendingProducts,
      approvedProducts,
      rejectedProducts,
      activeListings,
      inactiveListings,
      outOfStockCount,
      lowStockAgg,
      stockAgg,
    ] = await Promise.all([
      sellerModel.findById(sellerId).select('storeName storeSlug verificationStatus accountStatus'),
      productModel.countDocuments({ createdBySellerId: sellerId }),
      productModel.countDocuments({ createdBySellerId: sellerId, approvalStatus: 'DRAFT' }),
      productModel.countDocuments({ createdBySellerId: sellerId, approvalStatus: 'PENDING_APPROVAL' }),
      productModel.countDocuments({ createdBySellerId: sellerId, approvalStatus: 'APPROVED' }),
      productModel.countDocuments({ createdBySellerId: sellerId, approvalStatus: 'REJECTED' }),
      listingModel.countDocuments({ sellerId, listingStatus: 'ACTIVE' }),
      listingModel.countDocuments({ sellerId, listingStatus: 'INACTIVE' }),
      inventoryModel.countDocuments({ sellerId, availableQuantity: 0 }),
      inventoryModel.countDocuments({
        sellerId,
        availableQuantity: { $gt: 0 },
        $expr: { $lte: ['$availableQuantity', '$safetyStock'] },
      }),
      inventoryModel.aggregate<{ totalAvailable: number }>([
        { $match: { sellerId } },
        { $group: { _id: null, totalAvailable: { $sum: '$availableQuantity' } } },
      ]),
    ]);

    return {
      seller,
      products: {
        total: totalProducts,
        draft: draftProducts,
        pendingApproval: pendingProducts,
        approved: approvedProducts,
        rejected: rejectedProducts,
      },
      listings: {
        active: activeListings,
        inactive: inactiveListings,
      },
      inventory: {
        totalAvailableUnits: stockAgg[0]?.totalAvailable ?? 0,
        lowStock: lowStockAgg,
        outOfStock: outOfStockCount,
      },
    };
  }

  async listCategories() {
    const { categoryModel } = this.requireModels();
    return categoryModel.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
  }

  async listBrands() {
    const { brandModel } = this.requireModels();
    return brandModel.find({ isActive: true }).sort({ name: 1 });
  }

  async searchApprovedCatalogue(query: string, page = 1, limit = 20) {
    const { productModel } = this.requireModels();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const filter: Record<string, unknown> = { approvalStatus: 'APPROVED' };
    if (query.trim()) {
      filter.name = { $regex: escapeRegex(query), $options: 'i' };
    }
    const [items, total] = await Promise.all([
      productModel.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      productModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async listProducts(ctx: SellerRequestContext, params: { status?: string; search?: string; page: number; limit: number }) {
    const { productModel } = this.requireModels();
    const filter: Record<string, unknown> = { createdBySellerId: new Types.ObjectId(ctx.sellerId) };
    if (params.status) filter.approvalStatus = params.status;
    if (params.search?.trim()) filter.name = { $regex: escapeRegex(params.search), $options: 'i' };

    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [items, total] = await Promise.all([
      productModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      productModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async createProduct(ctx: SellerRequestContext, dto: CreateProductDto) {
    const { productModel } = this.requireModels();
    const validatedImageIds = assertValidProductImageIds(dto.imageAssetIds);
    const imageIds: Types.ObjectId[] = [];
    for (const rawId of validatedImageIds) {
      imageIds.push(await this.assertOwnedReadyFile(rawId, ctx));
    }

    const baseSlug = slugifyProductName(dto.name) || 'product';
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    return productModel.create({
      name: dto.name.trim(),
      slug,
      description: dto.description.trim(),
      shortDescription: dto.shortDescription?.trim(),
      categoryId: new Types.ObjectId(dto.categoryId),
      brandId: dto.brandId ? new Types.ObjectId(dto.brandId) : undefined,
      attributes: dto.attributes ?? {},
      imageAssetIds: imageIds,
      createdBySellerId: new Types.ObjectId(ctx.sellerId),
      approvalStatus: 'DRAFT', // Never auto-approve on creation
      seoTitle: dto.seoTitle?.trim(),
      seoDescription: dto.seoDescription?.trim(),
    });
  }

  async getProduct(ctx: SellerRequestContext, productId: Types.ObjectId) {
    const { productModel } = this.requireModels();
    const product = await productModel.findOne({ _id: productId, createdBySellerId: new Types.ObjectId(ctx.sellerId) });
    if (!product) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });
    }
    return product;
  }

  async updateProduct(ctx: SellerRequestContext, productId: Types.ObjectId, dto: UpdateProductDto) {
    const { productModel } = this.requireModels();
    const product = await this.getProduct(ctx, productId);
    if (product.approvalStatus === 'APPROVED') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Approved master products cannot be edited directly. Submit a correction request.',
      });
    }
    if (product.approvalStatus === 'ARCHIVED') {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Archived products cannot be edited.',
      });
    }

    const update: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    if (dto.name !== undefined) update.name = dto.name.trim();
    if (dto.description !== undefined) update.description = dto.description.trim();
    if (dto.shortDescription !== undefined) update.shortDescription = dto.shortDescription.trim();
    if (dto.categoryId !== undefined) update.categoryId = new Types.ObjectId(dto.categoryId);
    if (dto.brandId !== undefined) {
      if (dto.brandId) {
        update.brandId = new Types.ObjectId(dto.brandId);
      } else {
        unset.brandId = 1;
      }
    }
    if (dto.attributes !== undefined) update.attributes = dto.attributes;
    if (dto.seoTitle !== undefined) update.seoTitle = dto.seoTitle.trim();
    if (dto.seoDescription !== undefined) update.seoDescription = dto.seoDescription.trim();
    if (dto.imageAssetIds !== undefined) {
      const validatedImageIds = assertValidProductImageIds(dto.imageAssetIds);
      const imageIds: Types.ObjectId[] = [];
      for (const id of validatedImageIds) imageIds.push(await this.assertOwnedReadyFile(id, ctx));
      update.imageAssetIds = imageIds;
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys(update).length > 0) updateDoc.$set = update;
    if (Object.keys(unset).length > 0) updateDoc.$unset = unset;
    if (Object.keys(updateDoc).length === 0) return product;

    return productModel.findByIdAndUpdate(product._id, updateDoc, { new: true });
  }

  async deleteDraftProduct(ctx: SellerRequestContext, productId: Types.ObjectId) {
    const { productModel } = this.requireModels();
    const product = await this.getProduct(ctx, productId);
    if (product.approvalStatus !== 'DRAFT') {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Only DRAFT products can be deleted.',
      });
    }
    await productModel.deleteOne({ _id: product._id });
    return { deleted: true };
  }

  async submitProductForApproval(ctx: SellerRequestContext, productId: Types.ObjectId) {
    const { productModel, notificationModel } = this.requireModels();
    const product = await this.getProduct(ctx, productId);
    assertProductSubmittable(product.approvalStatus, ctx.sellerVerificationStatus);

    const updated = await productModel.findByIdAndUpdate(
      product._id,
      { $set: { approvalStatus: 'PENDING_APPROVAL' }, $unset: { rejectionReason: 1 } },
      { new: true },
    );

    await notificationModel.create({
      recipientUserId: new Types.ObjectId(ctx.userId),
      sellerId: new Types.ObjectId(ctx.sellerId),
      notificationType: 'PRODUCT_SUBMITTED',
      title: 'Product Submitted',
      message: `"${product.name}" has been submitted for admin approval.`,
      resourceType: 'products',
      resourceId: product._id,
    });
    return updated;
  }

  async listVariants(ctx: SellerRequestContext, productId: Types.ObjectId) {
    await this.getProduct(ctx, productId);
    const { variantModel } = this.requireModels();
    return variantModel.find({ productId }).sort({ createdAt: 1 });
  }

  async createVariant(ctx: SellerRequestContext, productId: Types.ObjectId, dto: CreateVariantDto) {
    await this.getProduct(ctx, productId);
    const { variantModel } = this.requireModels();
    return variantModel.create({
      productId,
      variantCode: dto.variantCode.trim().toUpperCase(),
      attributes: dto.attributes ?? {},
      size: dto.size?.trim(),
      colour: dto.colour?.trim(),
      weightOrVolume: dto.weightOrVolume?.trim(),
      isActive: true,
    });
  }

  async listListings(ctx: SellerRequestContext, page = 1, limit = 20) {
    const { listingModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [items, total] = await Promise.all([
      listingModel.find({ sellerId }).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      listingModel.countDocuments({ sellerId }),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async createListing(ctx: SellerRequestContext, dto: CreateListingDto) {
    assertValidListingPricing(dto.sellingPricePaise, dto.mrpPaise);
    const { productModel, listingModel, inventoryModel, movementModel } = this.requireModels();
    const product = await productModel.findById(dto.productId);
    if (!product) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Master product not found.' });
    }
    const isOwnDraft = product.createdBySellerId.toString() === ctx.sellerId;
    if (product.approvalStatus !== 'APPROVED' && !isOwnDraft) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Cannot create a listing for an unapproved product owned by another seller.',
      });
    }

    const sellerId = new Types.ObjectId(ctx.sellerId);
    const listing = await listingModel.create({
      sellerId,
      productId: product._id,
      variantId: dto.variantId ? new Types.ObjectId(dto.variantId) : null,
      sellerSku: dto.sellerSku.trim().toUpperCase(),
      sellingPricePaise: dto.sellingPricePaise,
      mrpPaise: dto.mrpPaise,
      currency: 'INR',
      listingStatus: 'DRAFT',
      fulfilmentType: 'SELLER_MANAGED',
      returnWindowDays: dto.returnWindowDays ?? 7,
    });

    const initialStock = dto.initialStock ?? 0;
    const inv = await inventoryModel.create({
      sellerId,
      listingId: listing._id,
      availableQuantity: initialStock,
      reservedQuantity: 0,
      safetyStock: 5,
      version: 1,
    });

    if (initialStock > 0) {
      await movementModel.create({
        inventoryId: inv._id,
        sellerId,
        listingId: listing._id,
        movementType: 'STOCK_ADD',
        quantity: initialStock,
        previousQuantity: 0,
        newQuantity: initialStock,
        reason: 'Initial listing stock',
        performedBy: new Types.ObjectId(ctx.userId),
      });
    }

    return listing;
  }

  async updateListing(ctx: SellerRequestContext, listingId: Types.ObjectId, dto: UpdateListingDto) {
    const { listingModel } = this.requireModels();
    const listing = await listingModel.findOne({ _id: listingId, sellerId: new Types.ObjectId(ctx.sellerId) });
    if (!listing) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Listing not found.' });
    }
    const selling = dto.sellingPricePaise ?? listing.sellingPricePaise;
    const mrp = dto.mrpPaise ?? listing.mrpPaise;
    assertValidListingPricing(selling, mrp);

    return listingModel.findByIdAndUpdate(
      listing._id,
      {
        $set: {
          sellingPricePaise: selling,
          mrpPaise: mrp,
          ...(dto.returnWindowDays !== undefined ? { returnWindowDays: dto.returnWindowDays } : {}),
        },
      },
      { new: true },
    );
  }

  async setListingStatus(
    ctx: SellerRequestContext,
    listingId: Types.ObjectId,
    nextStatus: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED',
  ) {
    const { listingModel, productModel } = this.requireModels();
    const listing = await listingModel.findOne({ _id: listingId, sellerId: new Types.ObjectId(ctx.sellerId) });
    if (!listing) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Listing not found.' });
    }
    if (nextStatus === 'ACTIVE') {
      const product = await productModel.findById(listing.productId);
      assertListingActivatable(
        ctx.sellerVerificationStatus,
        ctx.sellerAccountStatus,
        product?.approvalStatus ?? 'DRAFT',
      );
    }
    return listingModel.findByIdAndUpdate(listing._id, { $set: { listingStatus: nextStatus } }, { new: true });
  }

  async listInventory(ctx: SellerRequestContext, params: { status?: string; page: number; limit: number }) {
    const { inventoryModel } = this.requireModels();
    const filter: Record<string, unknown> = { sellerId: new Types.ObjectId(ctx.sellerId) };
    if (params.status === 'out-of-stock') filter.availableQuantity = 0;
    if (params.status === 'low-stock') {
      filter.availableQuantity = { $gt: 0 };
      filter.$expr = { $lte: ['$availableQuantity', '$safetyStock'] };
    }
    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [items, total] = await Promise.all([
      inventoryModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit),
      inventoryModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async adjustInventory(ctx: SellerRequestContext, inventoryId: Types.ObjectId, dto: AdjustInventoryDto) {
    const { inventoryModel, movementModel } = this.requireModels();
    if (dto.delta === 0) {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Adjustment delta must not be zero.' });
    }

    const sellerId = new Types.ObjectId(ctx.sellerId);
    const filter: Record<string, unknown> = { _id: inventoryId, sellerId };
    if (dto.delta < 0) {
      // Atomic conditional check prevents negative available stock and never touches reservedQuantity
      filter.availableQuantity = { $gte: Math.abs(dto.delta) };
    }

    const before = await inventoryModel.findOne({ _id: inventoryId, sellerId });
    if (!before) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Inventory record not found.' });
    }

    const updated = await inventoryModel.findOneAndUpdate(
      filter,
      { $inc: { availableQuantity: dto.delta, version: 1 } },
      { new: true },
    );

    if (!updated) {
      throw new BadRequestException({
        code: ERROR_CODES.INSUFFICIENT_STOCK,
        message: 'Insufficient available stock for this reduction.',
      });
    }

    await movementModel.create({
      inventoryId: updated._id,
      sellerId,
      listingId: updated.listingId,
      movementType: dto.delta > 0 ? 'STOCK_ADD' : 'STOCK_REMOVE',
      quantity: Math.abs(dto.delta),
      previousQuantity: before.availableQuantity,
      newQuantity: updated.availableQuantity,
      reason: dto.reason.trim(),
      performedBy: new Types.ObjectId(ctx.userId),
    });

    return updated;
  }

  async updateInventorySettings(ctx: SellerRequestContext, inventoryId: Types.ObjectId, dto: UpdateInventorySettingsDto) {
    const { inventoryModel } = this.requireModels();
    const updated = await inventoryModel.findOneAndUpdate(
      { _id: inventoryId, sellerId: new Types.ObjectId(ctx.sellerId) },
      { $set: { safetyStock: dto.safetyStock } },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Inventory record not found.' });
    }
    return updated;
  }

  async getInventoryHistory(ctx: SellerRequestContext, inventoryId: Types.ObjectId) {
    const { movementModel } = this.requireModels();
    return movementModel
      .find({ inventoryId, sellerId: new Types.ObjectId(ctx.sellerId) })
      .sort({ createdAt: -1 })
      .limit(100);
  }

  async listServiceability(ctx: SellerRequestContext) {
    const { serviceabilityModel } = this.requireModels();
    return serviceabilityModel.find({ sellerId: new Types.ObjectId(ctx.sellerId) }).sort({ createdAt: -1 });
  }

  async createServiceability(ctx: SellerRequestContext, dto: UpsertServiceabilityDto) {
    if (dto.estimatedMinDays > dto.estimatedMaxDays) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Minimum delivery days cannot exceed maximum delivery days.',
      });
    }
    const { serviceabilityModel } = this.requireModels();
    return serviceabilityModel.create({ ...dto, sellerId: new Types.ObjectId(ctx.sellerId) });
  }

  async deleteServiceability(ctx: SellerRequestContext, id: Types.ObjectId) {
    const { serviceabilityModel } = this.requireModels();
    const res = await serviceabilityModel.deleteOne({ _id: id, sellerId: new Types.ObjectId(ctx.sellerId) });
    if (res.deletedCount === 0) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Delivery rule not found.' });
    }
    return { deleted: true };
  }

  async listStaff(ctx: SellerRequestContext) {
    const { membershipModel } = this.requireModels();
    return membershipModel.find({ sellerId: new Types.ObjectId(ctx.sellerId), status: { $ne: 'REMOVED' } });
  }

  async updateStaffRole(ctx: SellerRequestContext, membershipId: Types.ObjectId, dto: UpdateStaffRoleDto) {
    if (ctx.sellerRole !== 'SELLER_OWNER') {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Only the seller owner can manage staff roles.' });
    }
    const { membershipModel } = this.requireModels();
    const target = await membershipModel.findOne({ _id: membershipId, sellerId: new Types.ObjectId(ctx.sellerId) });
    if (!target) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Staff membership not found.' });
    }
    const ownerCount = await membershipModel.countDocuments({
      sellerId: target.sellerId,
      sellerRole: 'SELLER_OWNER',
      status: 'ACTIVE',
    });
    assertCanRemoveOwner(target.sellerRole, ownerCount);
    return membershipModel.findByIdAndUpdate(target._id, { $set: { sellerRole: dto.sellerRole } }, { new: true });
  }

  async revokeStaff(ctx: SellerRequestContext, membershipId: Types.ObjectId) {
    if (ctx.sellerRole !== 'SELLER_OWNER') {
      throw new ForbiddenException({ code: ERROR_CODES.FORBIDDEN, message: 'Only the seller owner can remove staff.' });
    }
    const { membershipModel } = this.requireModels();
    const target = await membershipModel.findOne({ _id: membershipId, sellerId: new Types.ObjectId(ctx.sellerId) });
    if (!target) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Staff membership not found.' });
    }
    const ownerCount = await membershipModel.countDocuments({
      sellerId: target.sellerId,
      sellerRole: 'SELLER_OWNER',
      status: 'ACTIVE',
    });
    assertCanRemoveOwner(target.sellerRole, ownerCount);
    await membershipModel.updateOne({ _id: target._id }, { $set: { status: 'REMOVED' } });
    return { removed: true };
  }

  async listNotifications(userId: string) {
    const { notificationModel } = this.requireModels();
    return notificationModel
      .find({ recipientUserId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(50);
  }

  async markNotificationRead(userId: string, notificationId: Types.ObjectId) {
    const { notificationModel } = this.requireModels();
    const res = await notificationModel.findOneAndUpdate(
      { _id: notificationId, recipientUserId: new Types.ObjectId(userId) },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true },
    );
    if (!res) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Notification not found.' });
    }
    return res;
  }

  async markAllNotificationsRead(userId: string) {
    const { notificationModel } = this.requireModels();
    await notificationModel.updateMany(
      { recipientUserId: new Types.ObjectId(userId), isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    );
    return { updated: true };
  }
}
