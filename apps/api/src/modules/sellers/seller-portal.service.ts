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
import { ReferenceNumberService } from '../../common/services/reference-number.service';
import { escapeRegex } from '../../common/utils/filter-safety.util';
import type { BrandDocument } from '../catalog/schemas/brand.schema';
import type { CategoryDocument } from '../catalog/schemas/category.schema';
import type { ProductDocument } from '../catalog/schemas/product.schema';
import type { ProductRevisionDocument, ProductRevisionSnapshot } from '../catalog/schemas/product-revision.schema';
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
  CreateProductRevisionDto,
  CreateUnifiedProductDto,
  CreateVariantDto,
  LinkSellerDocumentDto,
  UpdateInventorySettingsDto,
  UpdateListingDto,
  UpdateProductDto,
  UpdateSellerProfileDto,
  UpdateStaffRoleDto,
  UpdateUnifiedProductDto,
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
import { SkuGeneratorService } from './sku-generator.service';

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
    @Optional() @InjectModel('ProductRevision') private readonly revisionModel?: Model<ProductRevisionDocument>,
    @Optional() private readonly skuGenerator?: SkuGeneratorService,
    @Optional() private readonly refService?: ReferenceNumberService,
  ) {}

  private async generateBackendSku(params: {
    categoryName?: string | null;
    productName?: string | null;
    colour?: string | null;
    size?: string | null;
    weightOrVolume?: string | null;
  }): Promise<string> {
    if (!this.skuGenerator) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'SKU generator service is unavailable.',
      });
    }
    return this.skuGenerator.generateSku(params);
  }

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
      revisionModel: this.revisionModel,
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

    const pendingOrdersCount = await sellerModel.db
      .collection('seller_orders')
      .countDocuments({ sellerId, orderStatus: { $in: ['CONFIRMED', 'ACCEPTED', 'PACKING', 'READY_TO_SHIP'] } })
      .catch(() => 0);
    const totalOrdersCount = await sellerModel.db
      .collection('seller_orders')
      .countDocuments({ sellerId })
      .catch(() => 0);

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
      orders: {
        total: totalOrdersCount,
        pending: pendingOrdersCount,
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
    const { productModel, categoryModel, variantModel } = this.requireModels();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const filter: Record<string, unknown> = { approvalStatus: 'APPROVED' };
    if (query.trim()) {
      filter.name = { $regex: escapeRegex(query), $options: 'i' };
    }
    const [products, total] = await Promise.all([
      productModel.find(filter).sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      productModel.countDocuments(filter),
    ]);
    const productIds = products.map((p) => p._id);
    const catIds = Array.from(new Set(products.map((p) => p.categoryId?.toString()).filter(Boolean))).map((id) => new Types.ObjectId(id));
    const [cats, variants] = await Promise.all([
      catIds.length ? categoryModel.find({ _id: { $in: catIds } }).select('name').lean() : Promise.resolve([]),
      productIds.length ? variantModel.find({ productId: { $in: productIds }, isActive: true }).lean() : Promise.resolve([]),
    ]);
    const catMap = new Map(cats.map((c) => [c._id.toString(), c.name]));
    const varMap = new Map<string, typeof variants>();
    for (const v of variants) {
      const k = v.productId.toString();
      const arr = varMap.get(k) ?? [];
      arr.push(v);
      varMap.set(k, arr);
    }
    const items = products.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription ?? '',
      categoryId: p.categoryId?.toString() ?? '',
      categoryName: catMap.get(p.categoryId?.toString() ?? '') ?? 'Uncategorised',
      primaryImageId: p.imageAssetIds?.[0]?.toString() ?? null,
      imageAssetIds: (p.imageAssetIds ?? []).map((id) => id.toString()),
      variants: (varMap.get(p._id.toString()) ?? []).map((v) => ({
        id: v._id.toString(),
        variantCode: v.variantCode,
        size: v.size ?? null,
        colour: v.colour ?? null,
        weightOrVolume: v.weightOrVolume ?? null,
        attributes: v.attributes ?? {},
        imageAssetIds: (v.imageAssetIds ?? []).map((id) => id.toString()),
      })),
    }));
    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async listProducts(ctx: SellerRequestContext, params: { status?: string; search?: string; categoryId?: string; page: number; limit: number }) {
    const { productModel, categoryModel, variantModel, listingModel, inventoryModel, revisionModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const filter: Record<string, unknown> = { createdBySellerId: sellerId };
    if (params.status) filter.approvalStatus = params.status;
    if (params.categoryId && Types.ObjectId.isValid(params.categoryId)) {
      filter.categoryId = new Types.ObjectId(params.categoryId);
    }
    if (params.search?.trim()) {
      const rx = { $regex: escapeRegex(params.search.trim()), $options: 'i' };
      const skuHits = await listingModel.find({ sellerId, sellerSku: rx }).select('productId').lean();
      const matchedProductIds = skuHits.map((h) => h.productId);
      filter.$or = [
        { name: rx },
        { referenceCode: rx },
        ...(matchedProductIds.length ? [{ _id: { $in: matchedProductIds } }] : []),
      ];
    }

    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [products, total] = await Promise.all([
      productModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      productModel.countDocuments(filter),
    ]);

    const productIds = products.map((p) => p._id);
    const catIds = Array.from(new Set(products.map((p) => p.categoryId?.toString()).filter(Boolean))).map((id) => new Types.ObjectId(id));
    const [cats, variants, listings, pendingRevisions] = await Promise.all([
      catIds.length ? categoryModel.find({ _id: { $in: catIds } }).select('name').lean() : Promise.resolve([]),
      productIds.length ? variantModel.find({ productId: { $in: productIds } }).select('productId').lean() : Promise.resolve([]),
      productIds.length ? listingModel.find({ sellerId, productId: { $in: productIds } }).lean() : Promise.resolve([]),
      productIds.length && revisionModel
        ? revisionModel.find({ productId: { $in: productIds }, status: 'PENDING_APPROVAL' }).select('productId').lean()
        : Promise.resolve([]),
    ]);
    const listingIds = listings.map((l) => l._id);
    const inventories = listingIds.length
      ? await inventoryModel.find({ sellerId, listingId: { $in: listingIds } }).select('listingId availableQuantity reservedQuantity').lean()
      : [];

    const catMap = new Map(cats.map((c) => [c._id.toString(), c.name]));
    const invByListing = new Map(inventories.map((i) => [i.listingId.toString(), i]));
    const varCountMap = new Map<string, number>();
    for (const v of variants) varCountMap.set(v.productId.toString(), (varCountMap.get(v.productId.toString()) ?? 0) + 1);
    const revCountMap = new Map<string, number>();
    for (const r of pendingRevisions) revCountMap.set(r.productId.toString(), (revCountMap.get(r.productId.toString()) ?? 0) + 1);

    const listingByProduct = new Map<string, typeof listings>();
    for (const l of listings) {
      const k = l.productId.toString();
      const arr = listingByProduct.get(k) ?? [];
      arr.push(l);
      listingByProduct.set(k, arr);
    }

    const items = products.map((p) => {
      const pid = p._id.toString();
      const pListings = listingByProduct.get(pid) ?? [];
      const prices = pListings.map((l) => l.sellingPricePaise);
      const totalStock = pListings.reduce((sum, l) => sum + (invByListing.get(l._id.toString())?.availableQuantity ?? 0), 0);
      return {
        id: pid,
        name: p.name,
        slug: p.slug,
        referenceCode: p.referenceCode ?? null,
        description: p.description,
        shortDescription: p.shortDescription ?? '',
        categoryId: p.categoryId?.toString() ?? '',
        categoryName: catMap.get(p.categoryId?.toString() ?? '') ?? 'Uncategorised',
        brandId: p.brandId?.toString() ?? null,
        imageAssetIds: (p.imageAssetIds ?? []).map((id) => id.toString()),
        primaryImageId: p.imageAssetIds?.[0]?.toString() ?? null,
        approvalStatus: p.approvalStatus,
        rejectionReason: p.rejectionReason ?? null,
        variantCount: varCountMap.get(pid) ?? 0,
        listingCount: pListings.length,
        sellerSku: pListings.length === 1 ? pListings[0]!.sellerSku : null,
        minPricePaise: prices.length ? Math.min(...prices) : null,
        maxPricePaise: prices.length ? Math.max(...prices) : null,
        totalAvailableStock: totalStock,
        listingStatuses: Array.from(new Set(pListings.map((l) => l.listingStatus))),
        pendingRevisionCount: revCountMap.get(pid) ?? 0,
        updatedAt: (p as unknown as { updatedAt?: Date }).updatedAt ?? null,
      };
    });

    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async createUnifiedProduct(ctx: SellerRequestContext, dto: CreateUnifiedProductDto) {
    const { productModel, categoryModel, variantModel, listingModel, inventoryModel, movementModel, notificationModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const userId = new Types.ObjectId(ctx.userId);
    const categoryDoc = await categoryModel.findById(dto.categoryId).select('name').lean();
    const categoryName = categoryDoc?.name ?? 'General';

    const validatedImageIds = assertValidProductImageIds(dto.imageAssetIds);
    const imageIds: Types.ObjectId[] = [];
    for (const rawId of validatedImageIds) {
      imageIds.push(await this.assertOwnedReadyFile(rawId, ctx));
    }

    const hasVariations = Boolean(dto.hasVariations && dto.variants && dto.variants.length > 0);
    if (!hasVariations && !dto.simpleOffer) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Provide pricing and stock details for a simple product, or add at least one variation.',
      });
    }

    // Validate pricing & variant codes BEFORE creating any database record.
    // SKUs are generated atomically by the backend (never trusted from client input).
    const seenVariantCodes = new Set<string>();
    const preparedVariants: Array<{
      variantCode: string;
      size?: string;
      colour?: string;
      weightOrVolume?: string;
      attributes: Record<string, string | number>;
      imageAssetIds: Types.ObjectId[];
      sellingPricePaise: number;
      mrpPaise: number;
      initialStock: number;
      safetyStock: number;
      returnWindowDays: number;
      isActive: boolean;
    }> = [];

    if (hasVariations) {
      for (const v of dto.variants!) {
        const code = v.variantCode.trim().toUpperCase();
        if (!code) throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Every variant must have a variant code.' });
        if (seenVariantCodes.has(code)) throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: `Duplicate variant combination "${code}".` });
        seenVariantCodes.add(code);
        assertValidListingPricing(v.sellingPricePaise, v.mrpPaise);
        const initialStock = Math.max(0, Math.floor(v.initialStock ?? 0));
        const safetyStock = Math.max(0, Math.floor(v.safetyStock ?? 5));
        const vImages: Types.ObjectId[] = [];
        for (const rawVid of assertValidProductImageIds(v.imageAssetIds)) {
          vImages.push(await this.assertOwnedReadyFile(rawVid, ctx));
        }
        preparedVariants.push({
          variantCode: code,
          size: v.size?.trim(),
          colour: v.colour?.trim(),
          weightOrVolume: v.weightOrVolume?.trim(),
          attributes: v.attributes ?? {},
          imageAssetIds: vImages,
          sellingPricePaise: v.sellingPricePaise,
          mrpPaise: v.mrpPaise,
          initialStock,
          safetyStock,
          returnWindowDays: v.returnWindowDays ?? 7,
          isActive: v.isActive ?? true,
        });
      }
    } else if (dto.simpleOffer) {
      assertValidListingPricing(dto.simpleOffer.sellingPricePaise, dto.simpleOffer.mrpPaise);
    }

    if (dto.submitForApproval) {
      assertProductSubmittable('DRAFT', ctx.sellerVerificationStatus);
    }

    // Create records with compensating rollback if any downstream insert fails
    let createdProductId: Types.ObjectId | null = null;
    const createdVariantIds: Types.ObjectId[] = [];
    const createdListingIds: Types.ObjectId[] = [];
    const createdInventoryIds: Types.ObjectId[] = [];

    try {
      const baseSlug = slugifyProductName(dto.name) || 'product';
      const slug = `${baseSlug}-${Date.now().toString(36)}`;
      const referenceCode = this.refService ? await this.refService.generate('PRD') : undefined;
      const product = await productModel.create({
        name: dto.name.trim(),
        slug,
        ...(referenceCode ? { referenceCode } : {}),
        description: dto.description.trim(),
        shortDescription: dto.shortDescription?.trim(),
        categoryId: new Types.ObjectId(dto.categoryId),
        brandId: dto.brandId ? new Types.ObjectId(dto.brandId) : undefined,
        attributes: dto.attributes ?? {},
        imageAssetIds: imageIds,
        createdBySellerId: sellerId,
        approvalStatus: dto.submitForApproval ? 'PENDING_APPROVAL' : 'DRAFT',
        seoTitle: dto.seoTitle?.trim(),
        seoDescription: dto.seoDescription?.trim(),
      });
      createdProductId = product._id;

      if (hasVariations) {
        for (const pv of preparedVariants) {
          const variant = await variantModel.create({
            productId: product._id,
            variantCode: pv.variantCode,
            size: pv.size,
            colour: pv.colour,
            weightOrVolume: pv.weightOrVolume,
            attributes: pv.attributes,
            imageAssetIds: pv.imageAssetIds,
            isActive: pv.isActive,
          });
          createdVariantIds.push(variant._id);

          const generatedSku = await this.generateBackendSku({
            categoryName,
            productName: dto.name,
            colour: pv.colour,
            size: pv.size,
            weightOrVolume: pv.weightOrVolume,
          });
          const listing = await listingModel.create({
            sellerId,
            productId: product._id,
            variantId: variant._id,
            sellerSku: generatedSku,
            sellingPricePaise: pv.sellingPricePaise,
            mrpPaise: pv.mrpPaise,
            currency: 'INR',
            listingStatus: 'DRAFT', // Never purchasable until product is APPROVED
            fulfilmentType: 'SELLER_MANAGED',
            returnWindowDays: pv.returnWindowDays,
          });
          createdListingIds.push(listing._id);

          const inv = await inventoryModel.create({
            sellerId,
            listingId: listing._id,
            availableQuantity: pv.initialStock,
            reservedQuantity: 0,
            safetyStock: pv.safetyStock,
            version: 1,
          });
          createdInventoryIds.push(inv._id);

          if (pv.initialStock > 0) {
            await movementModel.create({
              inventoryId: inv._id,
              sellerId,
              listingId: listing._id,
              movementType: 'STOCK_ADD',
              quantity: pv.initialStock,
              previousQuantity: 0,
              newQuantity: pv.initialStock,
              reason: 'Initial stock from unified product creation',
              performedBy: userId,
            });
          }
        }
      } else if (dto.simpleOffer) {
        const initialStock = Math.max(0, Math.floor(dto.simpleOffer.initialStock ?? 0));
        const safetyStock = Math.max(0, Math.floor(dto.simpleOffer.safetyStock ?? 5));
        const generatedSku = await this.generateBackendSku({
          categoryName,
          productName: dto.name,
        });
        const listing = await listingModel.create({
          sellerId,
          productId: product._id,
          variantId: null,
          sellerSku: generatedSku,
          sellingPricePaise: dto.simpleOffer.sellingPricePaise,
          mrpPaise: dto.simpleOffer.mrpPaise,
          currency: 'INR',
          listingStatus: 'DRAFT',
          fulfilmentType: 'SELLER_MANAGED',
          returnWindowDays: dto.simpleOffer.returnWindowDays ?? 7,
        });
        createdListingIds.push(listing._id);

        const inv = await inventoryModel.create({
          sellerId,
          listingId: listing._id,
          availableQuantity: initialStock,
          reservedQuantity: 0,
          safetyStock,
          version: 1,
        });
        createdInventoryIds.push(inv._id);

        if (initialStock > 0) {
          await movementModel.create({
            inventoryId: inv._id,
            sellerId,
            listingId: listing._id,
            movementType: 'STOCK_ADD',
            quantity: initialStock,
            previousQuantity: 0,
            newQuantity: initialStock,
            reason: 'Initial stock from unified product creation',
            performedBy: userId,
          });
        }
      }

      if (dto.submitForApproval) {
        await notificationModel.create({
          recipientUserId: userId,
          sellerId,
          notificationType: 'PRODUCT_SUBMITTED',
          title: 'Product Submitted',
          message: `"${product.name}" has been submitted for admin approval.`,
          resourceType: 'products',
          resourceId: product._id,
        });
      }

      return {
        id: product._id.toString(),
        product,
        variantCount: createdVariantIds.length,
        listingCount: createdListingIds.length,
      };
    } catch (err) {
      // Compensating cleanup on failure to prevent orphaned partial records
      if (createdInventoryIds.length) {
        await movementModel.deleteMany({ inventoryId: { $in: createdInventoryIds } }).catch(() => undefined);
        await inventoryModel.deleteMany({ _id: { $in: createdInventoryIds } }).catch(() => undefined);
      }
      if (createdListingIds.length) await listingModel.deleteMany({ _id: { $in: createdListingIds } }).catch(() => undefined);
      if (createdVariantIds.length) await variantModel.deleteMany({ _id: { $in: createdVariantIds } }).catch(() => undefined);
      if (createdProductId) await productModel.deleteOne({ _id: createdProductId }).catch(() => undefined);
      throw err;
    }
  }

  async getProductWorkspace(ctx: SellerRequestContext, productId: Types.ObjectId) {
    const { variantModel, listingModel, inventoryModel, revisionModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const product = await this.getProduct(ctx, productId);
    const [variants, listings, revisions] = await Promise.all([
      variantModel.find({ productId }).sort({ createdAt: 1 }).lean(),
      listingModel.find({ productId, sellerId }).sort({ createdAt: 1 }).lean(),
      revisionModel ? revisionModel.find({ productId, requestedBySellerId: sellerId }).sort({ createdAt: -1 }).lean() : Promise.resolve([]),
    ]);
    const listingIds = listings.map((l) => l._id);
    const inventories = listingIds.length
      ? await inventoryModel.find({ sellerId, listingId: { $in: listingIds } }).lean()
      : [];
    return { product, variants, listings, inventory: inventories, revisions };
  }

  async updateUnifiedProduct(ctx: SellerRequestContext, productId: Types.ObjectId, dto: UpdateUnifiedProductDto) {
    const { productModel, listingModel, inventoryModel, movementModel, notificationModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const userId = new Types.ObjectId(ctx.userId);
    const product = await this.getProduct(ctx, productId);

    if (product.approvalStatus !== 'DRAFT' && product.approvalStatus !== 'REJECTED') {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Only DRAFT or REJECTED products can be edited directly. Use Revisions for APPROVED products.',
      });
    }

    const update: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    if (dto.name !== undefined) update.name = dto.name.trim();
    if (dto.description !== undefined) update.description = dto.description.trim();
    if (dto.shortDescription !== undefined) update.shortDescription = dto.shortDescription.trim();
    if (dto.categoryId !== undefined) update.categoryId = new Types.ObjectId(dto.categoryId);
    if (dto.brandId !== undefined) {
      if (dto.brandId) update.brandId = new Types.ObjectId(dto.brandId);
      else unset.brandId = 1;
    }
    if (dto.attributes !== undefined) update.attributes = dto.attributes;
    if (dto.seoTitle !== undefined) update.seoTitle = dto.seoTitle.trim();
    if (dto.seoDescription !== undefined) update.seoDescription = dto.seoDescription.trim();
    if (dto.imageAssetIds !== undefined) {
      const validatedImageIds = assertValidProductImageIds(dto.imageAssetIds);
      const checked: Types.ObjectId[] = [];
      for (const rawId of validatedImageIds) {
        checked.push(await this.assertOwnedReadyFile(rawId, ctx));
      }
      update.imageAssetIds = checked;
    }

    if (dto.simpleOffer) {
      assertValidListingPricing(dto.simpleOffer.sellingPricePaise, dto.simpleOffer.mrpPaise);
      let listing = dto.simpleOffer.listingId
        ? await listingModel.findOne({ _id: new Types.ObjectId(dto.simpleOffer.listingId), productId: product._id, sellerId })
        : await listingModel.findOne({ productId: product._id, sellerId, variantId: null });

      if (listing) {
        // SKU is strictly immutable after backend assignment.
        await listingModel.updateOne(
          { _id: listing._id },
          {
            $set: {
              sellingPricePaise: dto.simpleOffer.sellingPricePaise,
              mrpPaise: dto.simpleOffer.mrpPaise,
              ...(dto.simpleOffer.returnWindowDays !== undefined
                ? { returnWindowDays: Math.max(0, Math.min(60, Math.floor(dto.simpleOffer.returnWindowDays))) }
                : {}),
            },
          },
        );
      } else {
        const { categoryModel } = this.requireModels();
        const catDoc = await categoryModel.findById(dto.categoryId ?? product.categoryId).select('name').lean();
        const generatedSku = await this.generateBackendSku({
          categoryName: catDoc?.name ?? 'General',
          productName: dto.name ?? product.name,
        });
        listing = await listingModel.create({
          sellerId,
          productId: product._id,
          variantId: null,
          sellerSku: generatedSku,
          sellingPricePaise: dto.simpleOffer.sellingPricePaise,
          mrpPaise: dto.simpleOffer.mrpPaise,
          currency: 'INR',
          listingStatus: 'DRAFT',
          fulfilmentType: 'SELLER_MANAGED',
          returnWindowDays: Math.max(0, Math.min(60, Math.floor(dto.simpleOffer.returnWindowDays ?? 7))),
        });
      }

      if (listing) {
        let inv = await inventoryModel.findOne({ sellerId, listingId: listing._id });
        const desiredQty = dto.simpleOffer.availableQuantity !== undefined
          ? Math.max(0, Math.floor(dto.simpleOffer.availableQuantity))
          : undefined;
        const desiredSafety = dto.simpleOffer.safetyStock !== undefined
          ? Math.max(0, Math.floor(dto.simpleOffer.safetyStock))
          : undefined;

        if (!inv) {
          const initialQty = desiredQty ?? 0;
          inv = await inventoryModel.create({
            sellerId,
            listingId: listing._id,
            availableQuantity: initialQty,
            reservedQuantity: 0,
            safetyStock: desiredSafety ?? 5,
            version: 1,
          });
          if (initialQty > 0) {
            await movementModel.create({
              inventoryId: inv._id,
              sellerId,
              listingId: listing._id,
              movementType: 'STOCK_ADD',
              quantity: initialQty,
              previousQuantity: 0,
              newQuantity: initialQty,
              reason: 'Initial stock set in product workspace',
              performedBy: userId,
            });
          }
        } else {
          if (desiredSafety !== undefined && desiredSafety !== inv.safetyStock) {
            await inventoryModel.updateOne({ _id: inv._id }, { $set: { safetyStock: desiredSafety } });
          }
          if (desiredQty !== undefined && desiredQty !== inv.availableQuantity) {
            const delta = desiredQty - inv.availableQuantity;
            const prevQty = inv.availableQuantity;
            const updatedInv = await inventoryModel.findOneAndUpdate(
              { _id: inv._id, sellerId, availableQuantity: prevQty },
              { $inc: { availableQuantity: delta, version: 1 } },
              { new: true },
            );
            if (updatedInv) {
              await movementModel.create({
                inventoryId: updatedInv._id,
                sellerId,
                listingId: listing._id,
                movementType: delta > 0 ? 'STOCK_ADD' : 'STOCK_REMOVE',
                quantity: Math.abs(delta),
                previousQuantity: prevQty,
                newQuantity: updatedInv.availableQuantity,
                reason: 'Updated in unified product workspace',
                performedBy: userId,
              });
            }
          }
        }
      }
    }

    if (dto.submitForApproval) {
      assertProductSubmittable(product.approvalStatus, ctx.sellerVerificationStatus);
      update.approvalStatus = 'PENDING_APPROVAL';
      unset.rejectionReason = 1;
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys(update).length > 0) updateDoc.$set = update;
    if (Object.keys(unset).length > 0) updateDoc.$unset = unset;
    if (Object.keys(updateDoc).length > 0) {
      await productModel.findByIdAndUpdate(product._id, updateDoc, { new: true });
    }

    if (dto.submitForApproval) {
      await notificationModel.create({
        recipientUserId: userId,
        sellerId,
        notificationType: 'PRODUCT_SUBMITTED',
        title: 'Product Submitted',
        message: `"${dto.name?.trim() || product.name}" has been submitted for admin approval.`,
        resourceType: 'products',
        resourceId: product._id,
      });
    }

    return this.getProductWorkspace(ctx, product._id);
  }

  async createProductRevision(ctx: SellerRequestContext, productId: Types.ObjectId, dto: CreateProductRevisionDto) {
    const { revisionModel, variantModel } = this.requireModels();
    if (!revisionModel) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Product revision storage is unavailable.',
      });
    }
    const product = await this.getProduct(ctx, productId);
    if (product.approvalStatus !== 'APPROVED') {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Revisions can only be requested for APPROVED products. Edit drafts or rejected products directly.',
      });
    }
    const existingPending = await revisionModel.findOne({
      productId: product._id,
      status: { $in: ['PENDING_APPROVAL', 'APPROVING'] },
    });
    if (existingPending) {
      throw new ConflictException({
        code: ERROR_CODES.CONFLICT,
        message: 'A revision request is already pending administrator review for this product.',
      });
    }

    const currentVariants = variantModel
      ? await variantModel.find({ productId: product._id }).sort({ createdAt: 1 }).lean()
      : [];

    const baseSnapshot: ProductRevisionSnapshot = {
      name: product.name,
      shortDescription: product.shortDescription,
      description: product.description,
      categoryId: product.categoryId.toString(),
      brandId: product.brandId ? product.brandId.toString() : null,
      attributes: product.attributes ?? {},
      imageAssetIds: (product.imageAssetIds ?? []).map((id) => id.toString()),
      seoTitle: product.seoTitle,
      seoDescription: product.seoDescription,
      variants: currentVariants.map((v) => ({
        variantId: v._id.toString(),
        variantCode: v.variantCode,
        size: v.size,
        colour: v.colour,
        weightOrVolume: v.weightOrVolume,
        attributes: v.attributes ?? {},
        imageAssetIds: (v.imageAssetIds ?? []).map((id) => id.toString()),
        isActive: v.isActive !== false,
      })),
    };

    const proposedChanges: ProductRevisionSnapshot = {};
    if (dto.name !== undefined) proposedChanges.name = dto.name.trim();
    if (dto.shortDescription !== undefined) proposedChanges.shortDescription = dto.shortDescription.trim();
    if (dto.description !== undefined) proposedChanges.description = dto.description.trim();
    if (dto.categoryId !== undefined) proposedChanges.categoryId = dto.categoryId;
    if (dto.brandId !== undefined) proposedChanges.brandId = dto.brandId || null;
    if (dto.attributes !== undefined) proposedChanges.attributes = dto.attributes;
    if (dto.seoTitle !== undefined) proposedChanges.seoTitle = dto.seoTitle.trim();
    if (dto.seoDescription !== undefined) proposedChanges.seoDescription = dto.seoDescription.trim();
    if (dto.imageAssetIds !== undefined) {
      const validatedIds = assertValidProductImageIds(dto.imageAssetIds);
      const checked: string[] = [];
      for (const rawId of validatedIds) {
        checked.push((await this.assertOwnedReadyFile(rawId, ctx)).toString());
      }
      proposedChanges.imageAssetIds = checked;
    }
    if (dto.variants !== undefined) {
      const seenCodes = new Set<string>();
      const normalizedVariants = [];
      for (const v of dto.variants) {
        const code = v.variantCode.trim().toUpperCase();
        if (!code || seenCodes.has(code)) {
          throw new BadRequestException({
            code: ERROR_CODES.VALIDATION_ERROR,
            message: `Duplicate or empty variant code "${code}".`,
          });
        }
        seenCodes.add(code);
        const validatedVarImgs = assertValidProductImageIds(v.imageAssetIds);
        const checkedVarImgs: string[] = [];
        for (const rawId of validatedVarImgs) {
          checkedVarImgs.push((await this.assertOwnedReadyFile(rawId, ctx)).toString());
        }
        normalizedVariants.push({
          ...(v.variantId ? { variantId: v.variantId } : {}),
          variantCode: code,
          ...(v.size !== undefined ? { size: v.size.trim() || undefined } : {}),
          ...(v.colour !== undefined ? { colour: v.colour.trim() || undefined } : {}),
          ...(v.weightOrVolume !== undefined ? { weightOrVolume: v.weightOrVolume.trim() || undefined } : {}),
          attributes: v.attributes ?? {},
          imageAssetIds: checkedVarImgs,
          isActive: v.isActive !== false,
        });
      }
      proposedChanges.variants = normalizedVariants;
    }

    if (Object.keys(proposedChanges).length === 0) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'No proposed changes were provided.',
      });
    }

    try {
      return await revisionModel.create({
        productId: product._id,
        requestedBySellerId: new Types.ObjectId(ctx.sellerId),
        baseCatalogueVersion: product.catalogueVersion ?? 1,
        status: 'PENDING_APPROVAL',
        baseSnapshot,
        proposedChanges,
        reason: dto.reason?.trim(),
      });
    } catch (err) {
      const e = err as { code?: number };
      if (e?.code === 11000) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: 'A revision request is already pending administrator review for this product.',
        });
      }
      throw err;
    }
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
    const referenceCode = this.refService ? await this.refService.generate('PRD') : undefined;

    return productModel.create({
      name: dto.name.trim(),
      slug,
      ...(referenceCode ? { referenceCode } : {}),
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
    const { listingModel, productModel, variantModel, inventoryModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const [listings, total] = await Promise.all([
      listingModel.find({ sellerId }).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      listingModel.countDocuments({ sellerId }),
    ]);
    const productIds = Array.from(new Set(listings.map((l) => l.productId.toString()))).map((id) => new Types.ObjectId(id));
    const variantIds = Array.from(new Set(listings.map((l) => l.variantId?.toString()).filter(Boolean) as string[])).map((id) => new Types.ObjectId(id));
    const listingIds = listings.map((l) => l._id);

    const [products, variants, inventories] = await Promise.all([
      productIds.length ? productModel.find({ _id: { $in: productIds } }).select('name slug approvalStatus imageAssetIds').lean() : Promise.resolve([]),
      variantIds.length ? variantModel.find({ _id: { $in: variantIds } }).select('variantCode colour size weightOrVolume').lean() : Promise.resolve([]),
      listingIds.length ? inventoryModel.find({ sellerId, listingId: { $in: listingIds } }).select('listingId availableQuantity reservedQuantity safetyStock').lean() : Promise.resolve([]),
    ]);
    const pMap = new Map(products.map((p) => [p._id.toString(), p]));
    const vMap = new Map(variants.map((v) => [v._id.toString(), v]));
    const iMap = new Map(inventories.map((i) => [i.listingId.toString(), i]));

    const items = listings.map((l) => {
      const prod = pMap.get(l.productId.toString());
      const v = l.variantId ? vMap.get(l.variantId.toString()) : null;
      const inv = iMap.get(l._id.toString());
      const variantLabel = v
        ? [v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode
        : null;
      return {
        id: l._id.toString(),
        productId: l.productId.toString(),
        productName: prod?.name ?? 'Unknown product',
        productSlug: prod?.slug ?? '',
        primaryImageId: prod?.imageAssetIds?.[0]?.toString() ?? null,
        productApprovalStatus: prod?.approvalStatus ?? 'DRAFT',
        variantId: l.variantId?.toString() ?? null,
        variantLabel,
        sellerSku: l.sellerSku,
        sellingPricePaise: l.sellingPricePaise,
        mrpPaise: l.mrpPaise,
        listingStatus: l.listingStatus,
        returnWindowDays: l.returnWindowDays,
        inventoryId: inv?._id.toString() ?? null,
        availableQuantity: inv?.availableQuantity ?? 0,
        reservedQuantity: inv?.reservedQuantity ?? 0,
        safetyStock: inv?.safetyStock ?? 5,
      };
    });

    return { items, meta: buildPaginationMeta(safePage, safeLimit, total) };
  }

  async createListing(ctx: SellerRequestContext, dto: CreateListingDto) {
    assertValidListingPricing(dto.sellingPricePaise, dto.mrpPaise);
    const { productModel, categoryModel, variantModel, listingModel, inventoryModel, movementModel } = this.requireModels();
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
    const variantOid = dto.variantId ? new Types.ObjectId(dto.variantId) : null;
    const duplicateOffer = await listingModel.findOne({
      sellerId,
      productId: product._id,
      variantId: variantOid,
      listingStatus: { $ne: 'ARCHIVED' },
    }).select('_id sellerSku').lean();
    if (duplicateOffer) {
      throw new ConflictException({
        code: ERROR_CODES.CONFLICT,
        message: `You already have an offer (${duplicateOffer.sellerSku}) for this product${variantOid ? ' variant' : ''}.`,
      });
    }

    const [catDoc, varDoc] = await Promise.all([
      categoryModel.findById(product.categoryId).select('name').lean(),
      variantOid ? variantModel.findById(variantOid).select('colour size weightOrVolume').lean() : Promise.resolve(null),
    ]);
    const generatedSku = await this.generateBackendSku({
      categoryName: catDoc?.name ?? 'General',
      productName: product.name,
      colour: varDoc?.colour,
      size: varDoc?.size,
      weightOrVolume: varDoc?.weightOrVolume,
    });

    const listing = await listingModel.create({
      sellerId,
      productId: product._id,
      variantId: variantOid,
      sellerSku: generatedSku,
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
      safetyStock: dto.safetyStock ?? 5,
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
    const { inventoryModel, listingModel, productModel, variantModel } = this.requireModels();
    const sellerId = new Types.ObjectId(ctx.sellerId);
    const filter: Record<string, unknown> = { sellerId };
    if (params.status === 'out-of-stock') filter.availableQuantity = 0;
    if (params.status === 'low-stock') {
      filter.availableQuantity = { $gt: 0 };
      filter.$expr = { $lte: ['$availableQuantity', '$safetyStock'] };
    }
    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 100);
    const [inventories, total] = await Promise.all([
      inventoryModel.find(filter).sort({ updatedAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
      inventoryModel.countDocuments(filter),
    ]);
    const listingIds = inventories.map((i) => i.listingId);
    const listings = listingIds.length ? await listingModel.find({ _id: { $in: listingIds } }).select('productId variantId sellerSku listingStatus').lean() : [];
    const productIds = Array.from(new Set(listings.map((l) => l.productId.toString()))).map((id) => new Types.ObjectId(id));
    const variantIds = Array.from(new Set(listings.map((l) => l.variantId?.toString()).filter(Boolean) as string[])).map((id) => new Types.ObjectId(id));
    const [products, variants] = await Promise.all([
      productIds.length ? productModel.find({ _id: { $in: productIds } }).select('name referenceCode imageAssetIds').lean() : Promise.resolve([]),
      variantIds.length ? variantModel.find({ _id: { $in: variantIds } }).select('variantCode colour size weightOrVolume').lean() : Promise.resolve([]),
    ]);
    const lMap = new Map(listings.map((l) => [l._id.toString(), l]));
    const pMap = new Map(products.map((p) => [p._id.toString(), p]));
    const vMap = new Map(variants.map((v) => [v._id.toString(), v]));

    const items = inventories.map((i) => {
      const l = lMap.get(i.listingId.toString());
      const p = l ? pMap.get(l.productId.toString()) : null;
      const v = l?.variantId ? vMap.get(l.variantId.toString()) : null;
      return {
        id: i._id.toString(),
        listingId: i.listingId.toString(),
        productId: l?.productId.toString() ?? null,
        productReferenceCode: (p as { referenceCode?: string } | null)?.referenceCode ?? null,
        productName: p?.name ?? 'Unknown product',
        primaryImageId: p?.imageAssetIds?.[0]?.toString() ?? null,
        sellerSku: l?.sellerSku ?? '—',
        variantLabel: v ? [v.colour, v.size, v.weightOrVolume].filter(Boolean).join(' / ') || v.variantCode : null,
        listingStatus: l?.listingStatus ?? 'DRAFT',
        availableQuantity: i.availableQuantity,
        reservedQuantity: i.reservedQuantity,
        onHandQuantity: i.availableQuantity + i.reservedQuantity,
        safetyStock: i.safetyStock,
        updatedAt: (i as unknown as { updatedAt?: Date }).updatedAt ?? null,
      };
    });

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
      previousQuantity: updated.availableQuantity - dto.delta,
      newQuantity: updated.availableQuantity,
      reason: dto.reason.trim(),
      performedBy: new Types.ObjectId(ctx.userId),
    });

    await this.maybeCreateLowStockNotification(ctx, updated);

    return updated;
  }

  private async maybeCreateLowStockNotification(
    ctx: SellerRequestContext,
    inv: { _id: Types.ObjectId; listingId: Types.ObjectId; availableQuantity: number; safetyStock: number },
  ) {
    if (inv.availableQuantity > inv.safetyStock) return;
    const { notificationModel, listingModel } = this.requireModels();
    const existingUnread = await notificationModel.findOne({
      recipientUserId: new Types.ObjectId(ctx.userId),
      notificationType: 'LOW_STOCK',
      resourceType: 'inventory',
      resourceId: inv._id,
      isRead: false,
    }).select('_id').lean();
    if (existingUnread) return;
    const listing = await listingModel.findById(inv.listingId).select('sellerSku').lean();
    const skuLabel = listing?.sellerSku ?? 'item';
    const isOos = inv.availableQuantity === 0;
    await notificationModel.create({
      recipientUserId: new Types.ObjectId(ctx.userId),
      sellerId: new Types.ObjectId(ctx.sellerId),
      notificationType: 'LOW_STOCK',
      title: isOos ? `Out of stock: ${skuLabel}` : `Low stock alert: ${skuLabel}`,
      message: isOos
        ? `SKU ${skuLabel} is out of stock (0 available). Restock to keep accepting orders.`
        : `SKU ${skuLabel} has ${inv.availableQuantity} unit(s) left (threshold: ${inv.safetyStock}).`,
      resourceType: 'inventory',
      resourceId: inv._id,
    });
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
    await this.maybeCreateLowStockNotification(ctx, updated);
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
    const memberships = await membershipModel
      .find({ sellerId: new Types.ObjectId(ctx.sellerId), status: { $ne: 'REMOVED' } })
      .lean();
    const userIds = Array.from(new Set(memberships.map((m) => m.userId?.toString()).filter(Boolean) as string[])).map(
      (id) => new Types.ObjectId(id),
    );
    const users = userIds.length
      ? await membershipModel.db
          .collection('users')
          .find({ _id: { $in: userIds } }, { projection: { fullName: 1, email: 1 } })
          .toArray()
      : [];
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    return memberships.map((m) => {
      const u = userMap.get(m.userId?.toString() ?? '');
      return {
        id: m._id.toString(),
        sellerRole: m.sellerRole,
        status: m.status,
        fullName: (u?.fullName as string | undefined) ?? null,
        email: (u?.email as string | undefined) ?? null,
      };
    });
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
