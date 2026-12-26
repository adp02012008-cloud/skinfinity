import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type InventoryReservationDocument = HydratedDocument<InventoryReservation>;

/**
 * NOTE: Intentionally NO TTL index on `expiresAt`.
 * Expired reservations must be released idempotently by application jobs
 * that atomically restore `availableQuantity` and decrement `reservedQuantity`.
 */
@Schema({ collection: COLLECTIONS.INVENTORY_RESERVATIONS, timestamps: true, strict: true })
export class InventoryReservation {
  @Prop({ required: true, trim: true, maxlength: 100 })
  reservationKey: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  buyerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'CheckoutSession' })
  checkoutSessionId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerListing', required: true })
  listingId: Types.ObjectId;

  @Prop({
    required: true,
    min: 1,
    validate: { validator: Number.isInteger, message: 'reservedQuantity must be a positive integer' },
  })
  reservedQuantity: number;

  @Prop({
    type: String,
    enum: ['ACTIVE', 'CONFIRMED', 'RELEASED', 'EXPIRED', 'CANCELLED'],
    default: 'ACTIVE',
  })
  status: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop()
  releasedAt?: Date;

  @Prop()
  confirmedAt?: Date;
}

export const InventoryReservationSchema = SchemaFactory.createForClass(InventoryReservation);
InventoryReservationSchema.index({ reservationKey: 1 }, { unique: true, name: 'uq_reservation_key' });
InventoryReservationSchema.index({ status: 1, expiresAt: 1 }, { name: 'idx_reservation_status_expiry' });
InventoryReservationSchema.index({ listingId: 1, status: 1 }, { name: 'idx_reservation_listing_status' });
