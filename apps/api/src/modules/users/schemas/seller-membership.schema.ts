import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type SellerMembershipDocument = HydratedDocument<SellerMembership>;

@Schema({ collection: COLLECTIONS.SELLER_MEMBERSHIPS, timestamps: true, strict: true })
export class SellerMembership {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['SELLER_OWNER', 'SELLER_MANAGER', 'SELLER_STAFF'],
    required: true,
  })
  sellerRole: string;

  @Prop({ type: [String], default: [] })
  permissionCodes: string[];

  @Prop({
    type: String,
    enum: ['INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED'],
    default: 'ACTIVE',
  })
  status: string;

  @Prop({ default: () => new Date() })
  joinedAt: Date;
}

export const SellerMembershipSchema = SchemaFactory.createForClass(SellerMembership);
SellerMembershipSchema.index({ sellerId: 1, userId: 1 }, { unique: true, name: 'uq_seller_membership_pair' });
SellerMembershipSchema.index({ userId: 1, status: 1 }, { name: 'idx_seller_membership_user' });
