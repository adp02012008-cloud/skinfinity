import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateReturnDto {
  @ApiProperty()
  @IsMongoId()
  sellerOrderId: string;

  @ApiProperty()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  itemRef: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}

export class ReviewReturnDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  reason?: string;
}

export class SchedulePickupDto {
  @ApiProperty()
  @IsDateString()
  pickupScheduledAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reverseCourierName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reverseTrackingNumber?: string;
}

export class InspectReturnDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(100)
  receivedQuantity: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(100)
  sellableQuantity: number;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(100)
  unsellableQuantity: number;

  @ApiProperty({
    enum: [
      'SELLABLE',
      'OPENED_BUT_SELLABLE',
      'DAMAGED',
      'DEFECTIVE',
      'WRONG_ITEM_RETURNED',
      'MISSING_ITEM',
      'UNSELLABLE',
      'REQUIRES_ADMIN_REVIEW',
    ],
  })
  @IsIn([
    'SELLABLE',
    'OPENED_BUT_SELLABLE',
    'DAMAGED',
    'DEFECTIVE',
    'WRONG_ITEM_RETURNED',
    'MISSING_ITEM',
    'UNSELLABLE',
    'REQUIRES_ADMIN_REVIEW',
  ])
  inspectionOutcome: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notes?: string;
}

export class CreateSupportTicketDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(3000)
  description: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  orderId?: string;
}

export class CreateSupportMessageDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  content: string;
}

export class ResolveTicketDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(600)
  resolution: string;
}

export class CreateDisputeDto {
  @ApiProperty()
  @IsMongoId()
  sellerOrderId: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  category: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  description: string;
}

export class ResolveDisputeDto {
  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  resolution: string;
}
