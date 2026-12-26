import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SupportTicketDocument = HydratedDocument<SupportTicket>;

@Schema({ collection: COLLECTIONS.SUPPORT_TICKETS, timestamps: true, strict: true })
export class SupportTicket {
  @Prop({ required: true, trim: true, uppercase: true, maxlength: 60 })
  ticketNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdByUserId: Types.ObjectId;

  @Prop({ type: String, enum: ['BUYER', 'SELLER'], required: true })
  contextRole: string;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 80 })
  category: string;

  @Prop({ type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], default: 'MEDIUM' })
  priority: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  subject: string;

  @Prop({ required: true, trim: true, maxlength: 3000 })
  description: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  assignedAdminId?: Types.ObjectId;

  @Prop({ type: String, enum: ['OPEN', 'IN_PROGRESS', 'WAITING_ON_USER', 'RESOLVED', 'CLOSED'], default: 'OPEN' })
  status: string;
}

export const SupportTicketSchema = SchemaFactory.createForClass(SupportTicket);
SupportTicketSchema.index({ ticketNumber: 1 }, { unique: true, name: 'uq_tickets_number' });
SupportTicketSchema.index({ createdByUserId: 1, status: 1 }, { name: 'idx_tickets_user_status' });
SupportTicketSchema.index({ assignedAdminId: 1, status: 1 }, { name: 'idx_tickets_admin_status' });
