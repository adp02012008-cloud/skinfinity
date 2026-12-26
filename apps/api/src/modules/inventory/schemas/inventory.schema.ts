import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type InventoryDocument = HydratedDocument<Inventory>;

/**
 * Quantity semantics:
 * `availableQuantity` ALREADY EXCLUDES `reservedQuantity`.
 * Total physical stock = availableQuantity + reservedQuantity.
 */
@Schema({ collection: COLLECTIONS.INVENTORY, timestamps: true, strict: true })
export class Inventory {
  @Prop({ type: Types.ObjectId, ref: 'Seller', required: true })
  sellerId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'SellerListing', required: true })
  listingId: Types.ObjectId;

  @Prop({
    required: true,
    default: 0,
    min: 0,
    validate: { validator: Number.isInteger, message: 'availableQuantity must be a non-negative integer' },
  })
  availableQuantity: number;

  @Prop({
    required: true,
    default: 0,
    min: 0,
    validate: { validator: Number.isInteger, message: 'reservedQuantity must be a non-negative integer' },
  })
  reservedQuantity: number;

  @Prop({
    required: true,
    default: 0,
    min: 0,
    validate: { validator: Number.isInteger, message: 'safetyStock must be a non-negative integer' },
  })
  safetyStock: number;

  @Prop({ required: true, default: 1, min: 1 })
  version: number;
}

export const InventorySchema = SchemaFactory.createForClass(Inventory);
InventorySchema.index({ listingId: 1 }, { unique: true, name: 'uq_inventory_listing' });
InventorySchema.index({ sellerId: 1, availableQuantity: 1 }, { name: 'idx_inventory_seller_stock' });
