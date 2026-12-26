import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type ShipmentEventDocument = HydratedDocument<ShipmentEvent>;

@Schema({ collection: COLLECTIONS.SHIPMENT_EVENTS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class ShipmentEvent {
  @Prop({ type: Types.ObjectId, ref: 'Shipment', required: true })
  shipmentId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 60 })
  status: string;

  @Prop({ required: true, trim: true, maxlength: 400 })
  description: string;

  @Prop({
    type: String,
    enum: ['SELLER_REPORTED', 'BUYER_CONFIRMED', 'ADMIN_VERIFIED', 'PROVIDER_VERIFIED', 'SYSTEM_GENERATED'],
    default: 'SELLER_REPORTED',
  })
  source?: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  updatedBy?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'FileAsset' })
  evidenceAssetId?: Types.ObjectId;

  @Prop({ required: true, default: () => new Date() })
  eventAt: Date;
}

export const ShipmentEventSchema = SchemaFactory.createForClass(ShipmentEvent);
ShipmentEventSchema.index({ shipmentId: 1, eventAt: -1 }, { name: 'idx_shipment_events_shipment_time' });
