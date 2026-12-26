import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type OutboxEventDocument = HydratedDocument<OutboxEvent>;

@Schema({ collection: COLLECTIONS.OUTBOX_EVENTS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class OutboxEvent {
  @Prop({ required: true, trim: true, maxlength: 120 })
  eventType: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  aggregateType: string;

  @Prop({ type: Types.ObjectId, required: true })
  aggregateId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  payload: Record<string, unknown>;

  @Prop({ type: String, enum: ['PENDING', 'PROCESSING', 'PROCESSED', 'FAILED'], default: 'PENDING' })
  status: string;

  @Prop({ default: 0, min: 0 })
  attemptCount: number;

  @Prop({ trim: true, maxlength: 120 })
  lockOwner?: string;

  @Prop({ trim: true, maxlength: 120 })
  leaseToken?: string;

  @Prop()
  leaseExpiresAt?: Date;

  @Prop({ trim: true, maxlength: 500 })
  lastError?: string;

  @Prop({ required: true, default: () => new Date() })
  scheduledAt: Date;

  @Prop()
  processedAt?: Date;
}

export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);
OutboxEventSchema.index({ status: 1, scheduledAt: 1 }, { name: 'idx_outbox_pending' });
OutboxEventSchema.index({ aggregateType: 1, aggregateId: 1 }, { name: 'idx_outbox_aggregate' });
