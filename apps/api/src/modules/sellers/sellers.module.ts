import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { COLLECTIONS } from '../../database/database.constants';
import { AuthModule } from '../auth/auth.module';
import { BrandSchema } from '../catalog/schemas/brand.schema';
import { CategorySchema } from '../catalog/schemas/category.schema';
import { ProductSchema } from '../catalog/schemas/product.schema';
import { ProductRevisionSchema } from '../catalog/schemas/product-revision.schema';
import { ProductVariantSchema } from '../catalog/schemas/product-variant.schema';
import { SellerListingSchema } from '../catalog/schemas/seller-listing.schema';
import { InventoryMovementSchema } from '../inventory/schemas/inventory-movement.schema';
import { InventorySchema } from '../inventory/schemas/inventory.schema';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { FileAssetSchema } from '../storage/schemas/file-asset.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SellerVerificationDocSchema } from './schemas/seller-document.schema';
import { SellerSchema } from './schemas/seller.schema';
import { SellerServiceabilitySchema } from './schemas/seller-serviceability.schema';
import { SellerContextGuard } from './seller-context.guard';
import { SellerPortalController } from './seller-portal.controller';
import { SellerPortalService } from './seller-portal.service';
import { SkuGeneratorService } from './sku-generator.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
            { name: 'SellerVerificationDoc', schema: SellerVerificationDocSchema, collection: COLLECTIONS.SELLER_DOCUMENTS },
            { name: 'SellerServiceability', schema: SellerServiceabilitySchema, collection: COLLECTIONS.SELLER_SERVICEABILITY },
            { name: 'SellerMembership', schema: SellerMembershipSchema, collection: COLLECTIONS.SELLER_MEMBERSHIPS },
            { name: 'Category', schema: CategorySchema, collection: COLLECTIONS.CATEGORIES },
            { name: 'Brand', schema: BrandSchema, collection: COLLECTIONS.BRANDS },
            { name: 'Product', schema: ProductSchema, collection: COLLECTIONS.PRODUCTS },
            { name: 'ProductVariant', schema: ProductVariantSchema, collection: COLLECTIONS.PRODUCT_VARIANTS },
            { name: 'ProductRevision', schema: ProductRevisionSchema, collection: COLLECTIONS.PRODUCT_REVISIONS },
            { name: 'SellerListing', schema: SellerListingSchema, collection: COLLECTIONS.SELLER_LISTINGS },
            { name: 'Inventory', schema: InventorySchema, collection: COLLECTIONS.INVENTORY },
            { name: 'InventoryMovement', schema: InventoryMovementSchema, collection: COLLECTIONS.INVENTORY_MOVEMENTS },
            { name: 'FileAsset', schema: FileAssetSchema, collection: COLLECTIONS.FILE_ASSETS },
            { name: 'Notification', schema: NotificationSchema, collection: COLLECTIONS.NOTIFICATIONS },
          ]),
        ]
      : []),
  ],
  controllers: [SellerPortalController],
  providers: [SellerContextGuard, SellerPortalService, SkuGeneratorService],
  exports: [SellerPortalService, SkuGeneratorService],
})
export class SellersModule {}
