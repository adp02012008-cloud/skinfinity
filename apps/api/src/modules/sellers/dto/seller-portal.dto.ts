import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateSellerProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  businessName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  storeName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(254)
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  logoAssetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  bannerAssetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  businessAddress?: {
    line1?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    country?: string;
  };
}

export class LinkSellerDocumentDto {
  @ApiProperty({
    enum: ['PAN_CARD', 'GST_CERTIFICATE', 'ADDRESS_PROOF', 'BANK_PROOF', 'BUSINESS_REGISTRATION', 'IDENTITY_PROOF'],
  })
  @IsEnum(['PAN_CARD', 'GST_CERTIFICATE', 'ADDRESS_PROOF', 'BANK_PROOF', 'BUSINESS_REGISTRATION', 'IDENTITY_PROOF'])
  documentType: string;

  @ApiProperty()
  @IsMongoId()
  fileAssetId: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  originalFilename: string;
}

export class CreateProductDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiProperty()
  @IsMongoId()
  categoryId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number | boolean>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A product can contain a maximum of 5 images.' })
  @IsMongoId({ each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number | boolean>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A product can contain a maximum of 5 images.' })
  @IsMongoId({ each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;
}

export class CreateVariantDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  variantCode: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  size?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  colour?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  weightOrVolume?: string;
}

export class CreateListingDto {
  @ApiProperty()
  @IsMongoId()
  productId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  variantId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  sellerSku: string;

  @ApiProperty({ description: 'Selling price in integer paise' })
  @IsInt()
  @Min(0)
  sellingPricePaise: number;

  @ApiProperty({ description: 'MRP in integer paise' })
  @IsInt()
  @Min(0)
  mrpPaise: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  initialStock?: number;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  safetyStock?: number;

  @ApiPropertyOptional({ default: 7 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  returnWindowDays?: number;
}

export class UpdateListingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sellingPricePaise?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  mrpPaise?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  returnWindowDays?: number;
}

export class AdjustInventoryDto {
  @ApiProperty({ description: 'Positive to add stock, negative to deduct available stock' })
  @IsInt()
  delta: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}

export class UpdateInventorySettingsDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  safetyStock: number;
}

export class UpsertServiceabilityDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @Matches(/^[1-9][0-9]{5}$/, { each: true })
  pinCodes: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  states?: string[];

  @ApiProperty({ description: 'Shipping charge in integer paise' })
  @IsInt()
  @Min(0)
  shippingChargePaise: number;

  @ApiPropertyOptional({ description: 'Free shipping threshold in integer paise' })
  @IsOptional()
  @IsInt()
  @Min(0)
  freeShippingThresholdPaise?: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(60)
  estimatedMinDays: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(90)
  estimatedMaxDays: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStaffRoleDto {
  @ApiProperty({ enum: ['SELLER_MANAGER', 'SELLER_STAFF'] })
  @IsEnum(['SELLER_MANAGER', 'SELLER_STAFF'])
  sellerRole: 'SELLER_MANAGER' | 'SELLER_STAFF';
}

export class CreateUnifiedProductDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiProperty()
  @IsMongoId()
  categoryId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number | boolean>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A product can contain a maximum of 5 images.' })
  @IsMongoId({ each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  hasVariations?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean;

  @ApiPropertyOptional({ description: 'Simple product offer when hasVariations is false' })
  @IsOptional()
  @IsObject()
  simpleOffer?: {
    sellerSku: string;
    sellingPricePaise: number;
    mrpPaise: number;
    initialStock?: number;
    safetyStock?: number;
    returnWindowDays?: number;
  };

  @ApiPropertyOptional({ description: 'Variant offers when hasVariations is true' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: 'A product can have at most 50 variants.' })
  variants?: Array<{
    variantCode: string;
    size?: string;
    colour?: string;
    weightOrVolume?: string;
    attributes?: Record<string, string | number>;
    imageAssetIds?: string[];
    sellerSku: string;
    sellingPricePaise: number;
    mrpPaise: number;
    initialStock?: number;
    safetyStock?: number;
    returnWindowDays?: number;
    isActive?: boolean;
  }>;
}

export class UpdateUnifiedProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number | boolean>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A product can contain a maximum of 5 images.' })
  @IsMongoId({ each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;

  @ApiPropertyOptional({ description: 'Updated simple offer fields (DRAFT/REJECTED products)' })
  @IsOptional()
  @IsObject()
  simpleOffer?: {
    listingId?: string;
    sellerSku?: string;
    sellingPricePaise: number;
    mrpPaise: number;
    availableQuantity?: number;
    safetyStock?: number;
    returnWindowDays?: number;
  };

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean;
}

export class CreateProductRevisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  brandId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string | number | boolean>;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A product can contain a maximum of 5 images.' })
  @IsMongoId({ each: true })
  imageAssetIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
