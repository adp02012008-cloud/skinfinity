import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { COLLECTIONS } from '../../database/database.constants';
import { AuthModule } from '../auth/auth.module';
import { BrandSchema } from '../catalog/schemas/brand.schema';
import { CategorySchema } from '../catalog/schemas/category.schema';
import { ProductSchema } from '../catalog/schemas/product.schema';
import { ProductVariantSchema } from '../catalog/schemas/product-variant.schema';
import { SellerListingSchema } from '../catalog/schemas/seller-listing.schema';
import { InventorySchema } from '../inventory/schemas/inventory.schema';
import { PromotionSchema } from '../promotions/schemas/promotion.schema';
import { ReviewSchema } from '../reviews/schemas/review.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { SellerServiceabilitySchema } from '../sellers/schemas/seller-serviceability.schema';
import { WishlistSchema } from '../shopping/schemas/wishlist.schema';
import { BuyerController } from './buyer.controller';
import { BuyerService } from './buyer.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Category', schema: CategorySchema, collection: COLLECTIONS.CATEGORIES },
            { name: 'Brand', schema: BrandSchema, collection: COLLECTIONS.BRANDS },
            { name: 'Product', schema: ProductSchema, collection: COLLECTIONS.PRODUCTS },
            { name: 'ProductVariant', schema: ProductVariantSchema, collection: COLLECTIONS.PRODUCT_VARIANTS },
            { name: 'SellerListing', schema: SellerListingSchema, collection: COLLECTIONS.SELLER_LISTINGS },
            { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
            { name: 'SellerServiceability', schema: SellerServiceabilitySchema, collection: COLLECTIONS.SELLER_SERVICEABILITY },
            { name: 'Inventory', schema: InventorySchema, collection: COLLECTIONS.INVENTORY },
            { name: 'Promotion', schema: PromotionSchema, collection: COLLECTIONS.PROMOTIONS },
            { name: 'Review', schema: ReviewSchema, collection: COLLECTIONS.REVIEWS },
            { name: 'Wishlist', schema: WishlistSchema, collection: COLLECTIONS.WISHLISTS },
          ]),
        ]
      : []),
  ],
  controllers: [BuyerController],
  providers: [BuyerService],
})
export class BuyerModule {}
