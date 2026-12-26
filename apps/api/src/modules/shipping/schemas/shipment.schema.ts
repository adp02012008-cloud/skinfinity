import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ShipmentDocument = HydratedDocument<Shipment>;

@Schema({ collection: COLLECTIONS.SHIPMENTS, timestamps: true, strict: true })
export class Shipment {
  @Prop({ type: Types.ObjectId, ref: 'SellerOrder', required: true })
  sellerOrderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  parentOrderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  buyerId?: Types.ObjectId;

  @Prop({ trim: true, uppercase: true, maxlength: 60 })
  shipmentNumber?: string;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({
    type: [
      {
        listingId: { type: String, required: true },
        productTitle: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    default: [],
    _id: false,
  })
  items?: Array<{ listingId: string; productTitle: string; quantity: number }>;

  @Prop({ trim: true, maxlength: 120 })
  courierName?: string;

  @Prop({ trim: true, maxlength: 120 })
  trackingNumber?: string;

  @Prop({ trim: true, maxlength: 500 })
  trackingUrl?: string;

  @Prop({ type: String, enum: ['SELF_DELIVERY', 'LOCAL_DELIVERY', 'COURIER'], default: 'SELF_DELIVERY' })
  shippingMethod: string;

  @Prop({
    type: String,
    enum: [
      'PENDING',
      'PACKING',
      'READY_TO_SHIP',
      'SHIPPED',
      'IN_TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'FAILED',
      'RETURNED',
      'CANCELLED',
    ],
    default: 'PENDING',
  })
  status: string;

  @Prop()
  dispatchedAt?: Date;

  @Prop()
  estimatedDeliveryAt?: Date;

  @Prop()
  deliveredAt?: Date;

  @Prop()
  deliveryConfirmedAt?: Date;

  @Prop({ trim: true, maxlength: 80 })
  failureReason?: string;

  @Prop({ default: 0, min: 0 })
  attemptCount?: number;

  @Prop({
    type: String,
    enum: ['NONE', 'INITIATED', 'IN_TRANSIT', 'RECEIVED'],
    default: 'NONE',
  })
  rtoStatus?: string;

  @Prop({ trim: true, maxlength: 500 })
  issueDescription?: string;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  deliveryProofAssetId?: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['UNCONFIRMED', 'SELLER_MARKED', 'BUYER_CONFIRMED', 'ADMIN_VERIFIED', 'DISPUTED'],
    default: 'UNCONFIRMED',
  })
  deliveryConfirmationStatus: string;
}

export const ShipmentSchema = SchemaFactory.createForClass(Shipment);
ShipmentSchema.index({ sellerOrderId: 1 }, { name: 'idx_shipments_seller_order' });
ShipmentSchema.index({ sellerId: 1, status: 1 }, { name: 'idx_shipments_seller_status' });
ShipmentSchema.index({ parentOrderId: 1 }, { name: 'idx_shipments_parent_order' });
ShipmentSchema.index({ buyerId: 1, status: 1 }, { name: 'idx_shipments_buyer_status' });
