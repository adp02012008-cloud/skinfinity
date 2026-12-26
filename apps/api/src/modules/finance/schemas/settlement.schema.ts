import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SettlementDocument = HydratedDocument<Settlement>;

@Schema({ collection: COLLECTIONS.SETTLEMENTS, timestamps: true, strict: true })
export class Settlement {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true, maxlength: 80 })
  settlementRef: string;

  @Prop({ required: true })
  periodStart: Date;

  @Prop({ required: true })
  periodEnd: Date;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'grossEligibleSalesPaise must be an integer' } })
  grossEligibleSalesPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'commissionPaise must be an integer' } })
  commissionPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'refundAdjustmentsPaise must be an integer' } })
  refundAdjustmentsPaise: number;

  @Prop({ required: true, default: 0, validate: { validator: Number.isSafeInteger, message: 'otherAdjustmentsPaise must be an integer' } })
  otherAdjustmentsPaise: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'netPayablePaise must be an integer' } })
  netPayablePaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({
    type: String,
    enum: ['DRAFT', 'ELIGIBLE', 'APPROVED', 'PROCESSING', 'PAID', 'FAILED', 'ON_HOLD'],
    default: 'DRAFT',
  })
  status: string;

  @Prop({ trim: true, maxlength: 120 })
  providerTransferRef?: string;

  @Prop()
  processedAt?: Date;
}

export const SettlementSchema = SchemaFactory.createForClass(Settlement);
SettlementSchema.index({ settlementRef: 1 }, { unique: true, name: 'uq_settlements_ref' });
SettlementSchema.index({ sellerId: 1, status: 1, createdAt: -1 }, { name: 'idx_settlements_seller_status' });
