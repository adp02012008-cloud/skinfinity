import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ReasonDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class CreateCategoryDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  parentCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  parentCategoryId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateBrandDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  slug: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;
}

export class UpdateBrandDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCommissionRuleDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: ['GLOBAL', 'CATEGORY', 'SELLER'] })
  @IsEnum(['GLOBAL', 'CATEGORY', 'SELLER'])
  scope: 'GLOBAL' | 'CATEGORY' | 'SELLER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED', 'HYBRID'] })
  @IsEnum(['PERCENTAGE', 'FIXED', 'HYBRID'])
  commissionType: 'PERCENTAGE' | 'FIXED' | 'HYBRID';

  @ApiProperty({ description: 'Basis points (1000 = 10%)' })
  @IsInt()
  @Min(0)
  @Max(10000)
  percentageBasisPoints: number;

  @ApiProperty({ description: 'Fixed commission in integer paise' })
  @IsInt()
  @Min(0)
  fixedAmountPaise: number;

  @ApiProperty()
  @IsDateString()
  effectiveFrom: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;
}

export class CommissionPreviewDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  sellingPricePaise: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(10000)
  percentageBasisPoints: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  fixedAmountPaise?: number;
}

export class UpdateSettingDto {
  @ApiProperty()
  value: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;
}

export class CreatePromotionDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @ApiProperty({ enum: ['BANNER', 'FLASH_DEAL', 'CATEGORY_SALE', 'SELLER_CAMPAIGN'] })
  @IsEnum(['BANNER', 'FLASH_DEAL', 'CATEGORY_SALE', 'SELLER_CAMPAIGN'])
  promotionType: 'BANNER' | 'FLASH_DEAL' | 'CATEGORY_SALE' | 'SELLER_CAMPAIGN';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  bannerImageAssetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ctaLabel?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  displayOrder?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  eligibleCategoryIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  eligibleProductIds?: string[];

  @ApiProperty()
  @IsDateString()
  startsAt: string;

  @ApiProperty()
  @IsDateString()
  endsAt: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePromotionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @ApiPropertyOptional({ enum: ['BANNER', 'FLASH_DEAL', 'CATEGORY_SALE', 'SELLER_CAMPAIGN'] })
  @IsOptional()
  @IsEnum(['BANNER', 'FLASH_DEAL', 'CATEGORY_SALE', 'SELLER_CAMPAIGN'])
  promotionType?: 'BANNER' | 'FLASH_DEAL' | 'CATEGORY_SALE' | 'SELLER_CAMPAIGN';

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  bannerImageAssetId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ctaLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  displayOrder?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  eligibleCategoryIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  eligibleProductIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
