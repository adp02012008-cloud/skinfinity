import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type CommissionRuleDocument = HydratedDocument<CommissionRule>;

@Schema({ collection: COLLECTIONS.COMMISSION_RULES, timestamps: true, strict: true })
export class CommissionRule {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ type: String, enum: ['GLOBAL', 'CATEGORY', 'SELLER'], required: true })
  scope: string;

  @Prop({ type: Types.ObjectId, ref: 'Seller', default: null })
  sellerId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Category', default: null })
  categoryId: Types.ObjectId | null;

  @Prop({ type: String, enum: ['PERCENTAGE', 'FIXED', 'HYBRID'], default: 'PERCENTAGE' })
  commissionType: string;

  @Prop({ required: true, default: 0, min: 0, max: 10000, validate: { validator: Number.isInteger, message: 'percentageBasisPoints must be an integer (0-10000)' } })
  percentageBasisPoints: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'fixedAmountPaise must be an integer' } })
  fixedAmountPaise: number;

  @Prop({ required: true })
  effectiveFrom: Date;

  @Prop()
  effectiveTo?: Date;

  @Prop({ required: true, default: 100, min: 1 })
  priority: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const CommissionRuleSchema = SchemaFactory.createForClass(CommissionRule);
CommissionRuleSchema.index({ scope: 1, isActive: 1, priority: 1 }, { name: 'idx_commission_scope_priority' });
CommissionRuleSchema.index({ sellerId: 1, isActive: 1 }, { name: 'idx_commission_seller' });
CommissionRuleSchema.index({ categoryId: 1, isActive: 1 }, { name: 'idx_commission_category' });
