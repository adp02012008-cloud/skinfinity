import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SessionDocument = HydratedDocument<Session>;

@Schema({ collection: COLLECTIONS.SESSIONS, timestamps: true, strict: true })
export class Session {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, select: false })
  refreshTokenHash: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  tokenFamilyId: string;

  @Prop({
    type: String,
    enum: ['ACTIVE', 'ROTATED', 'REVOKED', 'EXPIRED'],
    default: 'ACTIVE',
  })
  status: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ trim: true, maxlength: 250 })
  deviceInfo?: string;

  @Prop()
  revokedAt?: Date;
}

export const SessionSchema = SchemaFactory.createForClass(Session);
SessionSchema.index({ userId: 1, status: 1 }, { name: 'idx_sessions_user_status' });
SessionSchema.index({ tokenFamilyId: 1 }, { name: 'idx_sessions_family' });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl_sessions_expires_at' });
