import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SupportMessageDocument = HydratedDocument<SupportMessage>;

@Schema({ collection: COLLECTIONS.SUPPORT_MESSAGES, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class SupportMessage {
  @Prop({ type: Types.ObjectId, ref: 'SupportTicket', required: true })
  ticketId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  senderId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 3000 })
  content: string;

  @Prop({ type: [Types.ObjectId], ref: 'FileAsset', default: [] })
  attachmentAssetIds: Types.ObjectId[];

  @Prop({ default: false })
  isInternalNote: boolean;
}

export const SupportMessageSchema = SchemaFactory.createForClass(SupportMessage);
SupportMessageSchema.index({ ticketId: 1, createdAt: 1 }, { name: 'idx_support_msgs_ticket_time' });
