import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SettingDocument = HydratedDocument<Setting>;

@Schema({ collection: COLLECTIONS.SETTINGS, timestamps: { createdAt: false, updatedAt: true }, strict: true })
export class Setting {
  @Prop({ required: true, lowercase: true, trim: true, maxlength: 120 })
  key: string;

  // Justified Mixed field: configurable policy values (never store secrets here)
  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  value: unknown;

  @Prop({ required: true, trim: true, maxlength: 60 })
  category: string;

  @Prop({ trim: true, maxlength: 400 })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  updatedBy?: Types.ObjectId;
}

export const SettingSchema = SchemaFactory.createForClass(Setting);
SettingSchema.index({ key: 1 }, { unique: true, name: 'uq_settings_key' });
SettingSchema.index({ category: 1 }, { name: 'idx_settings_category' });
