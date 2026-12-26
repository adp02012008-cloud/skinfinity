import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type AuditLogDocument = HydratedDocument<AuditLog>;

@Schema({ collection: COLLECTIONS.AUDIT_LOGS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: 'User' })
  actorUserId?: Types.ObjectId;

  @Prop({ trim: true, maxlength: 60 })
  actorRole?: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  action: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  resourceType: string;

  @Prop({ trim: true, maxlength: 120 })
  resourceId?: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  changeSummary: Record<string, unknown>;

  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;

  @Prop({ trim: true, maxlength: 100 })
  requestId?: string;

  @Prop({ type: String, enum: ['SUCCESS', 'DENIED', 'FAILURE'], default: 'SUCCESS' })
  outcome: string;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 }, { name: 'idx_audit_created' });
AuditLogSchema.index({ actorUserId: 1, createdAt: -1 }, { name: 'idx_audit_actor_time' });
AuditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 }, { name: 'idx_audit_resource' });
