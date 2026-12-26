import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type FinancialAccountDocument = HydratedDocument<FinancialAccount>;

@Schema({ collection: COLLECTIONS.FINANCIAL_ACCOUNTS, timestamps: true, strict: true })
export class FinancialAccount {
  @Prop({ required: true, uppercase: true, trim: true, maxlength: 80 })
  accountCode: string;

  @Prop({ required: true, trim: true, maxlength: 140 })
  name: string;

  @Prop({
    type: String,
    enum: ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'],
    required: true,
  })
  accountType: string;

  @Prop({ type: String, enum: ['PLATFORM', 'SELLER', 'BUYER_CLEARING', 'GATEWAY'], required: true })
  ownerType: string;

  @Prop({ type: Types.ObjectId, default: null })
  ownerId: Types.ObjectId | null;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const FinancialAccountSchema = SchemaFactory.createForClass(FinancialAccount);
FinancialAccountSchema.index({ accountCode: 1 }, { unique: true, name: 'uq_fin_accounts_code' });
FinancialAccountSchema.index({ ownerType: 1, ownerId: 1, currency: 1 }, { name: 'idx_fin_accounts_owner' });
