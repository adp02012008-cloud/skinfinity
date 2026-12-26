import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type InventoryMovementDocument = HydratedDocument<InventoryMovement>;

@Schema({ collection: COLLECTIONS.INVENTORY_MOVEMENTS, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class InventoryMovement {
  @Prop({ type: Types.ObjectId, ref: 'Inventory', required: true })
  inventoryId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerListing', required: true })
  listingId: Types.ObjectId;

  @Prop({
    type: String,
    enum: [
      'STOCK_ADD',
      'STOCK_REMOVE',
      'RESERVATION',
      'RESERVATION_RELEASE',
      'ORDER_CONFIRM',
      'RETURN_RESTOCK',
      'MANUAL_ADJUSTMENT',
    ],
    required: true,
  })
  movementType: string;

  @Prop({ required: true, validate: { validator: Number.isInteger, message: 'quantity must be an integer' } })
  quantity: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isInteger, message: 'previousQuantity must be an integer' } })
  previousQuantity: number;

  @Prop({ required: true, min: 0, validate: { validator: Number.isInteger, message: 'newQuantity must be an integer' } })
  newQuantity: number;

  @Prop({ type: Types.ObjectId, ref: 'Order' })
  orderId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryReservation' })
  reservationId?: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 300 })
  reason: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  performedBy?: Types.ObjectId;
}

export const InventoryMovementSchema = SchemaFactory.createForClass(InventoryMovement);
InventoryMovementSchema.index({ inventoryId: 1, createdAt: -1 }, { name: 'idx_inv_movements_inv_time' });
InventoryMovementSchema.index({ sellerId: 1, createdAt: -1 }, { name: 'idx_inv_movements_seller_time' });
