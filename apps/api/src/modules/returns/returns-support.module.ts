import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { InventoryMovementSchema } from '../inventory/schemas/inventory-movement.schema';
import { InventorySchema } from '../inventory/schemas/inventory.schema';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { OrderSchema } from '../orders/schemas/order.schema';
import { SellerOrderSchema } from '../orders/schemas/seller-order.schema';
import { RefundSchema } from '../payments/schemas/refund.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { SupportMessageSchema } from '../support/schemas/support-message.schema';
import { SupportTicketSchema } from '../support/schemas/support-ticket.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import {
  AdminReturnsSupportController,
  BuyerReturnsSupportController,
  SellerReturnsSupportController,
} from './returns-support.controller';
import { ReturnsSupportService } from './returns-support.service';
import { DisputeSchema } from './schemas/dispute.schema';
import { ReturnRequestSchema } from './schemas/return.schema';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'ReturnRequest', schema: ReturnRequestSchema },
            { name: 'Dispute', schema: DisputeSchema },
            { name: 'SupportTicket', schema: SupportTicketSchema },
            { name: 'SupportMessage', schema: SupportMessageSchema },
            { name: 'Order', schema: OrderSchema },
            { name: 'SellerOrder', schema: SellerOrderSchema },
            { name: 'Refund', schema: RefundSchema },
            { name: 'Inventory', schema: InventorySchema },
            { name: 'InventoryMovement', schema: InventoryMovementSchema },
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
    BuyerReturnsSupportController,
    SellerReturnsSupportController,
    AdminReturnsSupportController,
  ],
  providers: [ReturnsSupportService],
  exports: [ReturnsSupportService],
})
export class ReturnsSupportModule {}
