import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS, SYSTEM_ROLE_CODES, type SystemRoleCode } from '../../../database/database.constants';

export type UserDocument = HydratedDocument<User>;

@Schema({ collection: COLLECTIONS.USERS, timestamps: true, strict: true })
export class User {
  @Prop({ required: true, trim: true, minlength: 2, maxlength: 120 })
  fullName: string;

  @Prop({ required: true, trim: true, maxlength: 254 })
  email: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 254 })
  normalizedEmail: string;

  @Prop({ trim: true, maxlength: 20 })
  phone?: string;

  @Prop({ required: true, select: false, minlength: 20, maxlength: 512 })
  passwordHash: string;

  @Prop({
    type: [String],
    enum: SYSTEM_ROLE_CODES,
    default: ['BUYER'],
  })
  roles: SystemRoleCode[];

  @Prop({
    type: String,
    enum: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'DELETED'],
    default: 'ACTIVE',
  })
  accountStatus: string;

  @Prop({ default: false })
  emailVerified: boolean;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  profileImageAssetId?: Types.ObjectId;

  @Prop()
  lastLoginAt?: Date;

  @Prop({
    type: String,
    enum: ['NONE', 'REQUESTED', 'COMPLETED'],
    default: 'NONE',
  })
  deletionStatus: string;

  @Prop()
  deletionRequestedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ normalizedEmail: 1 }, { unique: true, name: 'uq_users_normalized_email' });
UserSchema.index({ phone: 1 }, { unique: true, sparse: true, name: 'uq_users_phone' });
UserSchema.index({ roles: 1, accountStatus: 1 }, { name: 'idx_users_roles_status' });
