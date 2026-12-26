import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AddCartItemDto {
  @ApiProperty()
  @IsMongoId()
  listingId: string;

  @ApiProperty({ minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

export class UpdateCartItemDto {
  @ApiProperty({ minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

export class ApplyCouponDto {
  @ApiProperty({ example: 'SAVE100' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;
}

export class BuyNowItemDto {
  @ApiProperty()
  @IsMongoId()
  listingId: string;

  @ApiProperty({ minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

export class CheckoutQuoteDto {
  @ApiProperty()
  @IsMongoId()
  addressId: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  selectedListingIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @ApiPropertyOptional({ type: BuyNowItemDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BuyNowItemDto)
  buyNowItem?: BuyNowItemDto;
}

export class PlaceOrderDto {
  @ApiProperty()
  @IsMongoId()
  sessionId: string;
}

export class CancelOrderDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class SellerRejectOrderDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class SimulatePaymentDto {
  @ApiProperty({
    enum: ['SIMULATED_SUCCESS', 'SIMULATED_FAILURE', 'SIMULATED_PENDING', 'SIMULATED_TIMEOUT'],
  })
  @IsIn(['SIMULATED_SUCCESS', 'SIMULATED_FAILURE', 'SIMULATED_PENDING', 'SIMULATED_TIMEOUT'])
  outcome: 'SIMULATED_SUCCESS' | 'SIMULATED_FAILURE' | 'SIMULATED_PENDING' | 'SIMULATED_TIMEOUT';
}
