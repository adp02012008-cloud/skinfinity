import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type OrderStatusHistoryDocument = HydratedDocument<OrderStatusHistory>;

@Schema({ collection: COLLECTIONS.ORDER_STATUS_HISTORY, timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class OrderStatusHistory {
  @Prop({ type: String, enum: ['ORDER', 'SELLER_ORDER'], required: true })
  entityType: string;

  @Prop({ type: Types.ObjectId, required: true })
  entityId: Types.ObjectId;

  @Prop({ trim: true, maxlength: 60 })
  previousStatus?: string;

  @Prop({ required: true, trim: true, maxlength: 60 })
  newStatus: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  changedBy?: Types.ObjectId;

  @Prop({ trim: true, maxlength: 400 })
  reason?: string;
}

export const OrderStatusHistorySchema = SchemaFactory.createForClass(OrderStatusHistory);
OrderStatusHistorySchema.index({ entityType: 1, entityId: 1, createdAt: -1 }, { name: 'idx_order_history_entity' });
