import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type AddressDocument = HydratedDocument<Address>;

@Schema({ collection: COLLECTIONS.ADDRESSES, timestamps: true, strict: true })
export class Address {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  recipientName: string;

  @Prop({ required: true, trim: true, maxlength: 20 })
  phone: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  addressLine1: string;

  @Prop({ trim: true, maxlength: 200 })
  addressLine2?: string;

  @Prop({ trim: true, maxlength: 120 })
  landmark?: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  city: string;

  @Prop({ trim: true, maxlength: 80 })
  district?: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  state: string;

  @Prop({ required: true, trim: true, match: /^[1-9][0-9]{5}$/ })
  pinCode: string;

  @Prop({ required: true, trim: true, default: 'IN', uppercase: true, maxlength: 2 })
  country: string;

  @Prop({ type: String, enum: ['HOME', 'WORK', 'OTHER'], default: 'HOME' })
  addressType: string;

  @Prop({ default: false })
  isDefault: boolean;
}

export const AddressSchema = SchemaFactory.createForClass(Address);
AddressSchema.index({ userId: 1, isDefault: -1 }, { name: 'idx_addresses_user_default' });
