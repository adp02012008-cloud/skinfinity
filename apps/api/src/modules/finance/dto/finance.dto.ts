import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class VerifyPaymentDto {
  @ApiProperty()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  providerOrderId: string;

  @ApiProperty()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  providerPaymentId: string;

  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  signature: string;
}

export class CreateRefundDto {
  @ApiProperty()
  @IsMongoId()
  paymentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  sellerOrderId?: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  amountPaise: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(400)
  reason: string;
}

export class CreateSettlementDto {
  @ApiProperty()
  @IsMongoId()
  sellerId: string;

  @ApiProperty()
  @IsDateString()
  periodStart: string;

  @ApiProperty()
  @IsDateString()
  periodEnd: string;
}
