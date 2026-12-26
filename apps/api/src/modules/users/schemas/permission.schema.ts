import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type PermissionDocument = HydratedDocument<Permission>;

@Schema({ collection: COLLECTIONS.PERMISSIONS, timestamps: true, strict: true })
export class Permission {
  @Prop({ required: true, lowercase: true, trim: true, maxlength: 100 })
  code: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 60 })
  resource: string;

  @Prop({ required: true, lowercase: true, trim: true, maxlength: 60 })
  action: string;

  @Prop({ trim: true, maxlength: 400 })
  description?: string;
}

export const PermissionSchema = SchemaFactory.createForClass(Permission);
PermissionSchema.index({ code: 1 }, { unique: true, name: 'uq_permissions_code' });
PermissionSchema.index({ resource: 1, action: 1 }, { name: 'idx_permissions_resource_action' });
