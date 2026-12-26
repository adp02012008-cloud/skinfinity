import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type DisputeDocument = HydratedDocument<Dispute>;

@Schema({ collection: COLLECTIONS.DISPUTES, timestamps: true, strict: true })
export class Dispute {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 60 })
  disputeNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerOrder', required: true })
  sellerOrderId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 100 })
  category: string;

  @Prop({ required: true, trim: true, maxlength: 2000 })
  description: string;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  evidenceAssetIds: Types.ObjectId[];

  @Prop({ type: Types.ObjectId, ref: 'User' })
  assignedAdminId?: Types.ObjectId;

  @Prop({ type: String, enum: ['OPEN', 'IN_REVIEW', 'AWAITING_INFO', 'RESOLVED', 'CLOSED'], default: 'OPEN' })
  status: string;

  @Prop({ trim: true, maxlength: 1000 })
  resolution?: string;

  @Prop()
  resolvedAt?: Date;
}

export const DisputeSchema = SchemaFactory.createForClass(Dispute);
DisputeSchema.index({ disputeNumber: 1 }, { unique: true, name: 'uq_disputes_number' });
DisputeSchema.index({ status: 1, assignedAdminId: 1 }, { name: 'idx_disputes_status_admin' });
