import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { OrderStatusHistorySchema } from '../orders/schemas/order-status-history.schema';
import { OrderSchema } from '../orders/schemas/order.schema';
import { SellerOrderSchema } from '../orders/schemas/seller-order.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { FileAssetSchema } from '../storage/schemas/file-asset.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import { ShipmentEventSchema } from './schemas/shipment-event.schema';
import { ShipmentSchema } from './schemas/shipment.schema';
import {
  AdminDeliveryController,
  BuyerShipmentsController,
  SellerShipmentsController,
} from './shipping.controller';
import { ShippingService } from './shipping.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Shipment', schema: ShipmentSchema },
            { name: 'ShipmentEvent', schema: ShipmentEventSchema },
            { name: 'Order', schema: OrderSchema },
            { name: 'SellerOrder', schema: SellerOrderSchema },
            { name: 'OrderStatusHistory', schema: OrderStatusHistorySchema },
            { name: 'FileAsset', schema: FileAssetSchema },
            { name: 'Notification', schema: NotificationSchema },
            { name: 'AuditLog', schema: AuditLogSchema },
            { name: 'Seller', schema: SellerSchema },
            { name: 'SellerMembership', schema: SellerMembershipSchema },
            { name: 'Session', schema: SessionSchema },
            { name: 'User', schema: UserSchema },
          ]),
        ]
      : []),
  ],
  controllers: [
    SellerShipmentsController,
    BuyerShipmentsController,
    AdminDeliveryController,
  ],
  providers: [ShippingService],
  exports: [ShippingService],
})
export class ShippingModule {}
