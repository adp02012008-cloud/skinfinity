import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({ collection: COLLECTIONS.NOTIFICATIONS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  recipientUserId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller' })
  sellerId?: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 80 })
  notificationType: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  title: string;

  @Prop({ required: true, trim: true, maxlength: 600 })
  message: string;

  @Prop({ trim: true, maxlength: 80 })
  resourceType?: string;

  @Prop({ type: Types.ObjectId })
  resourceId?: Types.ObjectId;

  @Prop({ default: false })
  isRead: boolean;

  @Prop()
  readAt?: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index(
  { recipientUserId: 1, isRead: 1, createdAt: -1 },
  { name: 'idx_notifications_user_unread' },
);
