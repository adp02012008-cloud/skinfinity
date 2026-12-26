import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type InvoiceDocument = HydratedDocument<Invoice>;

@Schema({ collection: COLLECTIONS.INVOICES, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class Invoice {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 80 })
  invoiceNumber: string;

  @Prop({ type: String, enum: ['BUYER_ORDER', 'SELLER_COMMISSION', 'CREDIT_NOTE'], required: true })
  invoiceType: string;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  buyerId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  billingSnapshot: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  taxSnapshot: Record<string, unknown>;

  @Prop({ type: [MongooseSchema.Types.Mixed], required: true })
  items: Array<Record<string, unknown>>;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'subtotalPaise must be an integer' } })
  subtotalPaise: number;

  @Prop({ required: true, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'taxTotalPaise must be an integer' } })
  taxTotalPaise: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'grandTotalPaise must be an integer' } })
  grandTotalPaise: number;

  @Prop({ required: true, uppercase: true, default: 'INR', maxlength: 3 })
  currency: string;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  documentAssetId?: Types.ObjectId;

  @Prop({ required: true, default: () => new Date() })
  issuedAt: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
InvoiceSchema.index({ invoiceNumber: 1 }, { unique: true, name: 'uq_invoices_number' });
InvoiceSchema.index({ orderId: 1, invoiceType: 1 }, { name: 'idx_invoices_order_type' });
