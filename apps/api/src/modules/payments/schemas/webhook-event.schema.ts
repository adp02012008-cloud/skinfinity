import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;

@Schema({ collection: COLLECTIONS.WEBHOOK_EVENTS, timestamps: { createdAt: true, updatedAt: true }, strict: true })
export class WebhookEvent {
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 40 })
  provider: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  providerEventId: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  eventType: string;

  @Prop({ type: String, enum: ['RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'IGNORED'], default: 'RECEIVED' })
  status: string;

  @Prop({ type: Types.ObjectId, ref: 'Payment' })
  paymentId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ default: 0, min: 0 })
  retryCount: number;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  sanitizedPayload: Record<string, unknown>;

  @Prop()
  processedAt?: Date;
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
WebhookEventSchema.index({ provider: 1, providerEventId: 1 }, { unique: true, name: 'uq_webhook_provider_event' });
WebhookEventSchema.index({ status: 1, createdAt: 1 }, { name: 'idx_webhook_status_created' });
