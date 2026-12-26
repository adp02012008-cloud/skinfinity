import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type PasswordResetTokenDocument = HydratedDocument<PasswordResetToken>;

@Schema({ collection: COLLECTIONS.PASSWORD_RESET_TOKENS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class PasswordResetToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, select: false })
  tokenHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop()
  usedAt?: Date;
}

export const PasswordResetTokenSchema = SchemaFactory.createForClass(PasswordResetToken);
PasswordResetTokenSchema.index({ tokenHash: 1 }, { unique: true, name: 'uq_pwd_reset_token_hash' });
PasswordResetTokenSchema.index({ userId: 1, expiresAt: 1 }, { name: 'idx_pwd_reset_user_expires' });
PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl_pwd_reset_expires' });
