import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { COLLECTIONS } from '../../database/database.constants';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { BrandSchema } from '../catalog/schemas/brand.schema';
import { CategorySchema } from '../catalog/schemas/category.schema';
import { ProductSchema } from '../catalog/schemas/product.schema';
import { ProductRevisionSchema } from '../catalog/schemas/product-revision.schema';
import { ProductVariantSchema } from '../catalog/schemas/product-variant.schema';
import { SellerListingSchema } from '../catalog/schemas/seller-listing.schema';
import { CommissionRuleSchema } from '../finance/schemas/commission-rule.schema';
import { InventoryMovementSchema } from '../inventory/schemas/inventory-movement.schema';
import { InventorySchema } from '../inventory/schemas/inventory.schema';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { PromotionSchema } from '../promotions/schemas/promotion.schema';
import { SellerVerificationDocSchema } from '../sellers/schemas/seller-document.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { SettingSchema } from '../settings/schemas/setting.schema';
import { FileAssetSchema } from '../storage/schemas/file-asset.schema';
import { StorageModule } from '../storage/storage.module';
import { PermissionSchema } from '../users/schemas/permission.schema';
import { RoleSchema } from '../users/schemas/role.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import { AdminAccessGuard } from './admin-access.guard';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    StorageModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'User', schema: UserSchema, collection: COLLECTIONS.USERS },
            { name: 'Session', schema: SessionSchema, collection: COLLECTIONS.SESSIONS },
            { name: 'Role', schema: RoleSchema, collection: COLLECTIONS.ROLES },
            { name: 'Permission', schema: PermissionSchema, collection: COLLECTIONS.PERMISSIONS },
            { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
            { name: 'SellerVerificationDoc', schema: SellerVerificationDocSchema, collection: COLLECTIONS.SELLER_DOCUMENTS },
            { name: 'Product', schema: ProductSchema, collection: COLLECTIONS.PRODUCTS },
            { name: 'ProductVariant', schema: ProductVariantSchema, collection: COLLECTIONS.PRODUCT_VARIANTS },
            { name: 'ProductRevision', schema: ProductRevisionSchema, collection: COLLECTIONS.PRODUCT_REVISIONS },
            { name: 'SellerListing', schema: SellerListingSchema, collection: COLLECTIONS.SELLER_LISTINGS },
            { name: 'Category', schema: CategorySchema, collection: COLLECTIONS.CATEGORIES },
            { name: 'Brand', schema: BrandSchema, collection: COLLECTIONS.BRANDS },
            { name: 'Inventory', schema: InventorySchema, collection: COLLECTIONS.INVENTORY },
            { name: 'InventoryMovement', schema: InventoryMovementSchema, collection: COLLECTIONS.INVENTORY_MOVEMENTS },
            { name: 'CommissionRule', schema: CommissionRuleSchema, collection: COLLECTIONS.COMMISSION_RULES },
            { name: 'Setting', schema: SettingSchema, collection: COLLECTIONS.SETTINGS },
            { name: 'FileAsset', schema: FileAssetSchema, collection: COLLECTIONS.FILE_ASSETS },
            { name: 'AuditLog', schema: AuditLogSchema, collection: COLLECTIONS.AUDIT_LOGS },
            { name: 'Notification', schema: NotificationSchema, collection: COLLECTIONS.NOTIFICATIONS },
            { name: 'Promotion', schema: PromotionSchema, collection: COLLECTIONS.PROMOTIONS },
          ]),
        ]
      : []),
  ],
  controllers: [AdminController],
  providers: [AdminAccessGuard, AdminService],
})
export class AdminModule {}
