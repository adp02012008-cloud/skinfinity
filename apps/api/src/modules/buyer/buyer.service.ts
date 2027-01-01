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
import type { BrandDocument } from '../catalog/schemas/brand.schema';
import type { CategoryDocument } from '../catalog/schemas/category.schema';
import type { ProductDocument } from '../catalog/schemas/product.schema';
import type { ProductVariantDocument } from '../catalog/schemas/product-variant.schema';
import type { SellerListingDocument } from '../catalog/schemas/seller-listing.schema';
import type { InventoryDocument } from '../inventory/schemas/inventory.schema';
import type { PromotionDocument } from '../promotions/schemas/promotion.schema';
import type { ReviewDocument } from '../reviews/schemas/review.schema';
import type { SellerDocument } from '../sellers/schemas/seller.schema';
import type { SellerServiceabilityDocument } from '../sellers/schemas/seller-serviceability.schema';
import type { WishlistDocument } from '../shopping/schemas/wishlist.schema';
import {
  buildPublicProductProjection,
  buildPublicSellerProjection,
  calculateDiscountPercent,
  isSellerPubliclyEligible,
  selectBestAvailableOffer,
} from './buyer-rules';

@Injectable()
export class BuyerService {
  constructor(
    @Optional() @InjectModel('Category') private readonly categoryModel?: Model<CategoryDocument>,
    @Optional() @InjectModel('Brand') private readonly brandModel?: Model<BrandDocument>,
    @Optional() @InjectModel('Product') private readonly productModel?: Model<ProductDocument>,
    @Optional() @InjectModel('ProductVariant') private readonly variantModel?: Model<ProductVariantDocument>,
    @Optional() @InjectModel('SellerListing') private readonly listingModel?: Model<SellerListingDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
    @Optional() @InjectModel('SellerServiceability') private readonly serviceabilityModel?: Model<SellerServiceabilityDocument>,
    @Optional() @InjectModel('Inventory') private readonly inventoryModel?: Model<InventoryDocument>,
    @Optional() @InjectModel('Promotion') private readonly promotionModel?: Model<PromotionDocument>,
    @Optional() @InjectModel('Review') private readonly reviewModel?: Model<ReviewDocument>,
    @Optional() @InjectModel('Wishlist') private readonly wishlistModel?: Model<WishlistDocument>,
  ) {}

  private requireModels() {
    if (
      !this.categoryModel ||
      !this.brandModel ||
      !this.productModel ||
      !this.variantModel ||
      !this.listingModel ||
      !this.sellerModel ||
      !this.serviceabilityModel ||
      !this.inventoryModel ||
      !this.promotionModel ||
      !this.reviewModel ||
      !this.wishlistModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      categoryModel: this.categoryModel,
      brandModel: this.brandModel,
      productModel: this.productModel,
      variantModel: this.variantModel,
      listingModel: this.listingModel,
      sellerModel: this.sellerModel,
      serviceabilityModel: this.serviceabilityModel,
      inventoryModel: this.inventoryModel,
      promotionModel: this.promotionModel,
      reviewModel: this.reviewModel,
      wishlistModel: this.wishlistModel,
    };
  }

  async getHomepage() {
    const { categoryModel, brandModel, productModel, promotionModel } = this.requireModels();
    const now = new Date();
    const [categories, brands, newArrivals, promotions] = await Promise.all([
      categoryModel.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).limit(12),
      brandModel.find({ isActive: true }).sort({ name: 1 }).limit(12),
      productModel.find({ approvalStatus: 'APPROVED' }).sort({ approvedAt: -1, createdAt: -1 }).limit(12),
      promotionModel.find({ isActive: true, startsAt: { $lte: now }, endsAt: { $gte: now } }).limit(6),
    ]);
    return {
      categories,
      brands,
      newArrivals: newArrivals.map((p) => buildPublicProductProjection(p)),
      promotions,
    };
  }

  async listCategories() {
    const { categoryModel } = this.requireModels();
    return categoryModel.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
  }

  async getCategoryBySlug(slug: string) {
    const { categoryModel } = this.requireModels();
    const category = await categoryModel.findOne({ slug: slug.toLowerCase(), isActive: true });
    if (!category) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Category not found.' });
    return category;
  }

  async listBrands() {
    const { brandModel } = this.requireModels();
    return brandModel.find({ isActive: true }).sort({ name: 1 });
  }

  async getBrandBySlug(slug: string) {
    const { brandModel } = this.requireModels();
    const brand = await brandModel.findOne({ slug: slug.toLowerCase(), isActive: true });
    if (!brand) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Brand not found.' });
    return brand;
  }

  async searchProducts(params: {
    q?: string;
    categoryId?: string;
    brandId?: string;
    sort?: string;
    page: number;
    limit: number;
  }) {
    const { productModel } = this.requireModels();
    const filter: Record<string, unknown> = { approvalStatus: 'APPROVED' };
    if (params.categoryId && Types.ObjectId.isValid(params.categoryId)) {
      filter.categoryId = new Types.ObjectId(params.categoryId);
    }
    if (params.brandId && Types.ObjectId.isValid(params.brandId)) {
      filter.brandId = new Types.ObjectId(params.brandId);
    }
    if (params.q?.trim()) {
      const safeRegex = escapeRegex(params.q, 80);
      filter.name = { $regex: safeRegex, $options: 'i' };
    }

    const safePage = Math.max(1, params.page);
    const safeLimit = Math.min(Math.max(1, params.limit), 48);

    const [items, total] = await Promise.all([
      productModel
        .find(filter)
        .sort({ approvedAt: -1, createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit),
      productModel.countDocuments(filter),
    ]);

    return {
      items: items.map((p) => buildPublicProductProjection(p)),
      meta: buildPaginationMeta(safePage, safeLimit, total),
    };
  }

  async getSearchSuggestions(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      return { products: [], categories: [], brands: [] };
    }
    const { productModel, categoryModel, brandModel } = this.requireModels();
    const regex = { $regex: escapeRegex(trimmed, 60), $options: 'i' };
    const [products, categories, brands] = await Promise.all([
      productModel.find({ approvalStatus: 'APPROVED', name: regex }).select('name slug').limit(5),
      categoryModel.find({ isActive: true, name: regex }).select('name slug').limit(3),
      brandModel.find({ isActive: true, name: regex }).select('name slug').limit(3),
    ]);
    return { products, categories, brands };
  }

  async getProductBySlug(slug: string) {
    const { productModel, variantModel, listingModel, sellerModel, inventoryModel, reviewModel } = this.requireModels();
    const product = await productModel.findOne({ slug: slug.toLowerCase(), approvalStatus: 'APPROVED' });
    if (!product) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not found.' });

    const [variants, listings, reviews] = await Promise.all([
      variantModel.find({ productId: product._id, isActive: true }),
      listingModel.find({ productId: product._id, listingStatus: 'ACTIVE' }),
      reviewModel.find({ productId: product._id, moderationStatus: 'APPROVED' }).select('rating title description createdAt').sort({ createdAt: -1 }).limit(10),
    ]);

    const sellerIds = Array.from(new Set(listings.map((l) => l.sellerId.toString()))).map((id) => new Types.ObjectId(id));
    const listingIds = listings.map((l) => l._id);

    const [sellers, inventories] = await Promise.all([
      sellerModel.find({ _id: { $in: sellerIds }, verificationStatus: 'APPROVED', accountStatus: 'ACTIVE' }),
      inventoryModel.find({ listingId: { $in: listingIds } }).select('listingId availableQuantity'),
    ]);

    const sellerMap = new Map(sellers.map((s) => [s._id.toString(), s]));
    const invMap = new Map(inventories.map((i) => [i.listingId.toString(), i.availableQuantity]));

    const offers = listings
      .map((l) => {
        const seller = sellerMap.get(l.sellerId.toString());
        if (!seller) return null;
        const available = invMap.get(l._id.toString()) ?? 0;
        return {
          listingId: l._id.toString(),
          variantId: l.variantId ? l.variantId.toString() : null,
          sellerId: seller._id.toString(),
          sellerStoreName: seller.storeName,
          sellerStoreSlug: seller.storeSlug,
          sellerVerificationStatus: seller.verificationStatus,
          sellerAccountStatus: seller.accountStatus,
          listingStatus: l.listingStatus,
          sellingPricePaise: l.sellingPricePaise,
          mrpPaise: l.mrpPaise,
          discountPercent: calculateDiscountPercent(l.sellingPricePaise, l.mrpPaise),
          availableQuantity: available,
          inStock: available > 0,
        };
      })
      .filter((o): o is NonNullable<typeof o> => o !== null);

    const defaultOffer = selectBestAvailableOffer(offers);

    return {
      product: buildPublicProductProjection(product),
      variants: variants.map((v) => ({
        id: v._id.toString(),
        variantCode: v.variantCode,
        size: v.size ?? null,
        colour: v.colour ?? null,
        weightOrVolume: v.weightOrVolume ?? null,
        attributes: v.attributes ?? {},
        imageUrls: (v.imageAssetIds ?? []).map((id) => `/api/v1/files/public/${id.toString()}`),
        isActive: v.isActive,
      })),
      offers: offers.map(({ sellerVerificationStatus: _sv, sellerAccountStatus: _sa, availableQuantity: _aq, ...pub }) => pub),
      defaultListingId: defaultOffer?.listingId ?? null,
      reviews,
    };
  }

  async getSellerStorefront(slug: string) {
    const { sellerModel, listingModel, productModel } = this.requireModels();
    const seller = await sellerModel.findOne({ storeSlug: slug.toLowerCase() });
    if (!seller || !isSellerPubliclyEligible(seller)) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller storefront not found.' });
    }
    const listings = await listingModel.find({ sellerId: seller._id, listingStatus: 'ACTIVE' }).select('productId').limit(48);
    const productIds = Array.from(new Set(listings.map((l) => l.productId.toString()))).map((id) => new Types.ObjectId(id));
    const products = await productModel.find({ _id: { $in: productIds }, approvalStatus: 'APPROVED' });

    return {
      seller: buildPublicSellerProjection(seller),
      products: products.map((p) => buildPublicProductProjection(p)),
    };
  }

  async checkListingServiceability(listingId: Types.ObjectId, pinCode: string) {
    if (!/^[1-9][0-9]{5}$/.test(pinCode)) {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION_ERROR, message: 'Enter a valid 6-digit Indian PIN code.' });
    }
    const { listingModel, sellerModel, serviceabilityModel } = this.requireModels();
    const listing = await listingModel.findOne({ _id: listingId, listingStatus: 'ACTIVE' });
    if (!listing) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Listing not found.' });
    const seller = await sellerModel.findById(listing.sellerId);
    if (!seller || !isSellerPubliclyEligible(seller)) {
      return { serviceable: false, message: 'Seller is currently unavailable.' };
    }
    const rule = await serviceabilityModel.findOne({ sellerId: seller._id, isActive: true, pinCodes: pinCode });
    if (!rule) {
      return { serviceable: false, message: 'Delivery is not available for this PIN code.' };
    }
    return {
      serviceable: true,
      pinCode,
      shippingChargePaise: rule.shippingChargePaise,
      freeShippingThresholdPaise: rule.freeShippingThresholdPaise ?? null,
      estimatedMinDays: rule.estimatedMinDays,
      estimatedMaxDays: rule.estimatedMaxDays,
    };
  }

  async getWishlist(userId: string) {
    const { wishlistModel, productModel } = this.requireModels();
    const entries = await wishlistModel.find({ buyerId: new Types.ObjectId(userId) }).sort({ createdAt: -1 });
    const products = await productModel.find({
      _id: { $in: entries.map((e) => e.productId) },
      approvalStatus: 'APPROVED',
    });
    const productMap = new Map(products.map((p) => [p._id.toString(), buildPublicProductProjection(p)]));
    return entries.map((e) => ({
      id: e._id.toString(),
      productId: e.productId.toString(),
      listingId: e.listingId?.toString() ?? null,
      product: productMap.get(e.productId.toString()) ?? null,
      available: productMap.has(e.productId.toString()),
    }));
  }

  async addToWishlist(userId: string, productId: Types.ObjectId, listingId?: string) {
    const { wishlistModel, productModel } = this.requireModels();
    const product = await productModel.findOne({ _id: productId, approvalStatus: 'APPROVED' }).select('_id');
    if (!product) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Product not available.' });
    return wishlistModel.findOneAndUpdate(
      { buyerId: new Types.ObjectId(userId), productId },
      { $setOnInsert: { listingId: listingId && Types.ObjectId.isValid(listingId) ? new Types.ObjectId(listingId) : null } },
      { upsert: true, new: true },
    );
  }

  async removeFromWishlist(userId: string, wishlistId: Types.ObjectId) {
    const { wishlistModel } = this.requireModels();
    const res = await wishlistModel.deleteOne({ _id: wishlistId, buyerId: new Types.ObjectId(userId) });
    if (res.deletedCount === 0) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Wishlist item not found.' });
    }
    return { deleted: true };
  }
}
