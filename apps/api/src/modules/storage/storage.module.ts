import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { COLLECTIONS } from '../../database/database.constants';
import { AuthModule } from '../auth/auth.module';
import { ProductSchema } from '../catalog/schemas/product.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { GridFsProvider } from './providers/gridfs.provider';
import { FileAssetSchema } from './schemas/file-asset.schema';
import { FileValidationService } from './services/file-validation.service';
import { ImageProcessingService } from './services/image-processing.service';
import { StorageService } from './services/storage.service';
import { StorageController } from './storage.controller';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'FileAsset', schema: FileAssetSchema, collection: COLLECTIONS.FILE_ASSETS },
            { name: 'Product', schema: ProductSchema, collection: COLLECTIONS.PRODUCTS },
            { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
          ]),
        ]
      : []),
  ],
  controllers: [StorageController],
  providers: [GridFsProvider, FileValidationService, ImageProcessingService, StorageService],
  exports: [StorageService, FileValidationService, ImageProcessingService],
})
export class StorageModule {}
