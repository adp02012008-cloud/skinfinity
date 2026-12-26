import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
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

export class ShipmentItemDto {
  @ApiProperty()
  @IsMongoId()
  listingId: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class CreateShipmentDto {
  @ApiProperty({ enum: ['SELF_DELIVERY', 'LOCAL_DELIVERY', 'COURIER'], default: 'SELF_DELIVERY' })
  @IsIn(['SELF_DELIVERY', 'LOCAL_DELIVERY', 'COURIER'])
  shippingMethod: 'SELF_DELIVERY' | 'LOCAL_DELIVERY' | 'COURIER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  courierName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  trackingUrl?: string;

  @ApiProperty({ type: [ShipmentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ShipmentItemDto)
  items: ShipmentItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  estimatedDeliveryAt?: string;
}

export class TrackingEventDto {
  @ApiProperty({ enum: ['IN_TRANSIT', 'OUT_FOR_DELIVERY'] })
  @IsIn(['IN_TRANSIT', 'OUT_FOR_DELIVERY'])
  status: 'IN_TRANSIT' | 'OUT_FOR_DELIVERY';

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(400)
  description: string;
}

export class ReportDeliveryFailureDto {
  @ApiProperty({
    enum: [
      'CUSTOMER_UNAVAILABLE',
      'INCORRECT_ADDRESS',
      'CUSTOMER_REFUSED',
      'COURIER_DELAY',
      'DELIVERY_AREA_UNAVAILABLE',
      'PACKAGE_DAMAGED',
      'PACKAGE_LOST',
      'OTHER',
    ],
  })
  @IsIn([
    'CUSTOMER_UNAVAILABLE',
    'INCORRECT_ADDRESS',
    'CUSTOMER_REFUSED',
    'COURIER_DELAY',
    'DELIVERY_AREA_UNAVAILABLE',
    'PACKAGE_DAMAGED',
    'PACKAGE_LOST',
    'OTHER',
  ])
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class ReportDeliveryIssueDto {
  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  description: string;
}

export class AdminDeliveryReviewDto {
  @ApiProperty({ enum: ['ADMIN_VERIFIED', 'DISPUTED'] })
  @IsIn(['ADMIN_VERIFIED', 'DISPUTED'])
  decision: 'ADMIN_VERIFIED' | 'DISPUTED';

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(400)
  reason: string;
}

export class AttachDeliveryProofDto {
  @ApiProperty()
  @IsMongoId()
  fileAssetId: string;
}
