import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { ProductVariantSchema } from '../catalog/schemas/product-variant.schema';
import { ProductSchema } from '../catalog/schemas/product.schema';
import { SellerListingSchema } from '../catalog/schemas/seller-listing.schema';
import { InventoryMovementSchema } from '../inventory/schemas/inventory-movement.schema';
import { InventoryReservationSchema } from '../inventory/schemas/inventory-reservation.schema';
import { InventorySchema } from '../inventory/schemas/inventory.schema';
import { OutboxEventSchema } from '../jobs/schemas/outbox-event.schema';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { OrderStatusHistorySchema } from '../orders/schemas/order-status-history.schema';
import { OrderSchema } from '../orders/schemas/order.schema';
import { SellerOrderSchema } from '../orders/schemas/seller-order.schema';
import { PaymentAttemptSchema } from '../payments/schemas/payment-attempt.schema';
import { PaymentSchema } from '../payments/schemas/payment.schema';
import { CouponRedemptionSchema } from '../promotions/schemas/coupon-redemption.schema';
import { CouponSchema } from '../promotions/schemas/coupon.schema';
import { SellerServiceabilitySchema } from '../sellers/schemas/seller-serviceability.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { CartSchema } from '../shopping/schemas/cart.schema';
import { CheckoutSessionSchema } from '../shopping/schemas/checkout-session.schema';
import { AddressSchema } from '../users/schemas/address.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import {
  AdminOrderController,
  BuyerCommerceController,
  SellerOrderController,
} from './commerce.controller';
import { CommerceService } from './commerce.service';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Cart', schema: CartSchema },
            { name: 'CheckoutSession', schema: CheckoutSessionSchema },
            { name: 'Order', schema: OrderSchema },
            { name: 'SellerOrder', schema: SellerOrderSchema },
            { name: 'OrderStatusHistory', schema: OrderStatusHistorySchema },
            { name: 'SellerListing', schema: SellerListingSchema },
            { name: 'Product', schema: ProductSchema },
            { name: 'ProductVariant', schema: ProductVariantSchema },
            { name: 'Seller', schema: SellerSchema },
            { name: 'SellerMembership', schema: SellerMembershipSchema },
            { name: 'SellerServiceability', schema: SellerServiceabilitySchema },
            { name: 'Inventory', schema: InventorySchema },
            { name: 'InventoryReservation', schema: InventoryReservationSchema },
            { name: 'InventoryMovement', schema: InventoryMovementSchema },
            { name: 'Payment', schema: PaymentSchema },
            { name: 'PaymentAttempt', schema: PaymentAttemptSchema },
            { name: 'Coupon', schema: CouponSchema },
            { name: 'CouponRedemption', schema: CouponRedemptionSchema },
            { name: 'Address', schema: AddressSchema },
            { name: 'User', schema: UserSchema },
            { name: 'Session', schema: SessionSchema },
            { name: 'Notification', schema: NotificationSchema },
            { name: 'AuditLog', schema: AuditLogSchema },
            { name: 'OutboxEvent', schema: OutboxEventSchema },
          ]),
        ]
      : []),
  ],
  controllers: [BuyerCommerceController, SellerOrderController, AdminOrderController],
  providers: [CommerceService],
  exports: [CommerceService],
})
export class CommerceModule {}
