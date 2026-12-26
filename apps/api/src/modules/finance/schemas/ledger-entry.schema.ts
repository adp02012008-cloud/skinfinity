import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type LedgerEntryDocument = HydratedDocument<LedgerEntry>;

@Schema({ collection: COLLECTIONS.LEDGER_ENTRIES, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class LedgerEntry {
  @Prop({ type: Types.ObjectId, ref: 'LedgerTransaction', required: true })
  ledgerTransactionId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'FinancialAccount', required: true })
  financialAccountId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller', default: null })
  sellerId: Types.ObjectId | null;

  @Prop({ type: String, enum: ['DEBIT', 'CREDIT'], required: true })
  direction: string;

  @Prop({ required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'amountPaise must be a positive integer' } })
  amountPaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;
}

export const LedgerEntrySchema = SchemaFactory.createForClass(LedgerEntry);
LedgerEntrySchema.index({ ledgerTransactionId: 1 }, { name: 'idx_ledger_entries_tx' });
LedgerEntrySchema.index({ financialAccountId: 1, createdAt: -1 }, { name: 'idx_ledger_entries_account_time' });
LedgerEntrySchema.index({ sellerId: 1, createdAt: -1 }, { name: 'idx_ledger_entries_seller_time' });
