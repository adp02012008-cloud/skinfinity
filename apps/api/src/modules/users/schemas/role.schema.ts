import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { COLLECTIONS, SYSTEM_ROLE_CODES, type SystemRoleCode } from '../../../database/database.constants';

export type RoleDocument = HydratedDocument<Role>;

@Schema({ collection: COLLECTIONS.ROLES, timestamps: true, strict: true })
export class Role {
  @Prop({ required: true, trim: true, maxlength: 80 })
  name: string;

  @Prop({ required: true, uppercase: true, trim: true, enum: SYSTEM_ROLE_CODES })
  code: SystemRoleCode;

  @Prop({ trim: true, maxlength: 400 })
  description?: string;

  @Prop({ type: [String], default: [] })
  permissionCodes: string[];

  @Prop({ default: true })
  isSystemRole: boolean;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
RoleSchema.index({ code: 1 }, { unique: true, name: 'uq_roles_code' });
