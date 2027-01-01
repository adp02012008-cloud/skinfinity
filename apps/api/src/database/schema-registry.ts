import type { ModelDefinition } from '@nestjs/mongoose';
import { COLLECTIONS } from './database.constants';

import { UserSchema } from '../modules/users/schemas/user.schema';
import { RoleSchema } from '../modules/users/schemas/role.schema';
import { PermissionSchema } from '../modules/users/schemas/permission.schema';
import { SessionSchema } from '../modules/users/schemas/session.schema';
import { PasswordResetTokenSchema } from '../modules/users/schemas/password-reset-token.schema';
import { SellerMembershipSchema } from '../modules/users/schemas/seller-membership.schema';
import { AddressSchema } from '../modules/users/schemas/address.schema';

import { SellerSchema } from '../modules/sellers/schemas/seller.schema';
import { SellerVerificationDocSchema } from '../modules/sellers/schemas/seller-document.schema';
import { SellerServiceabilitySchema } from '../modules/sellers/schemas/seller-serviceability.schema';

import { CategorySchema } from '../modules/catalog/schemas/category.schema';
import { BrandSchema } from '../modules/catalog/schemas/brand.schema';
import { ProductSchema } from '../modules/catalog/schemas/product.schema';
import { ProductRevisionSchema } from '../modules/catalog/schemas/product-revision.schema';
import { ProductVariantSchema } from '../modules/catalog/schemas/product-variant.schema';
import { SellerListingSchema } from '../modules/catalog/schemas/seller-listing.schema';

import { InventorySchema } from '../modules/inventory/schemas/inventory.schema';
import { InventoryReservationSchema } from '../modules/inventory/schemas/inventory-reservation.schema';
import { InventoryMovementSchema } from '../modules/inventory/schemas/inventory-movement.schema';

import { CartSchema } from '../modules/shopping/schemas/cart.schema';
import { WishlistSchema } from '../modules/shopping/schemas/wishlist.schema';
import { CheckoutSessionSchema } from '../modules/shopping/schemas/checkout-session.schema';

import { OrderSchema } from '../modules/orders/schemas/order.schema';
import { SellerOrderSchema } from '../modules/orders/schemas/seller-order.schema';
import { OrderStatusHistorySchema } from '../modules/orders/schemas/order-status-history.schema';

import { PaymentSchema } from '../modules/payments/schemas/payment.schema';
import { PaymentAttemptSchema } from '../modules/payments/schemas/payment-attempt.schema';
import { WebhookEventSchema } from '../modules/payments/schemas/webhook-event.schema';
import { RefundSchema } from '../modules/payments/schemas/refund.schema';

import { CommissionRuleSchema } from '../modules/finance/schemas/commission-rule.schema';
import { FinancialAccountSchema } from '../modules/finance/schemas/financial-account.schema';
import { LedgerTransactionSchema } from '../modules/finance/schemas/ledger-transaction.schema';
import { LedgerEntrySchema } from '../modules/finance/schemas/ledger-entry.schema';
import { SettlementSchema } from '../modules/finance/schemas/settlement.schema';
import { SettlementItemSchema } from '../modules/finance/schemas/settlement-item.schema';
import { InvoiceSchema } from '../modules/finance/schemas/invoice.schema';

import { ShipmentSchema } from '../modules/shipping/schemas/shipment.schema';
import { ShipmentEventSchema } from '../modules/shipping/schemas/shipment-event.schema';

import { ReturnRequestSchema } from '../modules/returns/schemas/return.schema';
import { DisputeSchema } from '../modules/returns/schemas/dispute.schema';

import { ReviewSchema } from '../modules/reviews/schemas/review.schema';

import { CouponSchema } from '../modules/promotions/schemas/coupon.schema';
import { CouponRedemptionSchema } from '../modules/promotions/schemas/coupon-redemption.schema';
import { PromotionSchema } from '../modules/promotions/schemas/promotion.schema';

import { SupportTicketSchema } from '../modules/support/schemas/support-ticket.schema';
import { SupportMessageSchema } from '../modules/support/schemas/support-message.schema';

import { NotificationSchema } from '../modules/notifications/schemas/notification.schema';

import { JobSchema } from '../modules/jobs/schemas/job.schema';
import { OutboxEventSchema } from '../modules/jobs/schemas/outbox-event.schema';

import { AuditLogSchema } from '../modules/audit/schemas/audit-log.schema';
import { SettingSchema } from '../modules/settings/schemas/setting.schema';
import { FileAssetSchema } from '../modules/storage/schemas/file-asset.schema';

export const ALL_SCHEMA_DEFINITIONS: ModelDefinition[] = [
  { name: 'User', schema: UserSchema, collection: COLLECTIONS.USERS },
  { name: 'Role', schema: RoleSchema, collection: COLLECTIONS.ROLES },
  { name: 'Permission', schema: PermissionSchema, collection: COLLECTIONS.PERMISSIONS },
  { name: 'Session', schema: SessionSchema, collection: COLLECTIONS.SESSIONS },
  { name: 'PasswordResetToken', schema: PasswordResetTokenSchema, collection: COLLECTIONS.PASSWORD_RESET_TOKENS },
  { name: 'SellerMembership', schema: SellerMembershipSchema, collection: COLLECTIONS.SELLER_MEMBERSHIPS },
  { name: 'Address', schema: AddressSchema, collection: COLLECTIONS.ADDRESSES },
  { name: 'Seller', schema: SellerSchema, collection: COLLECTIONS.SELLERS },
  { name: 'SellerVerificationDoc', schema: SellerVerificationDocSchema, collection: COLLECTIONS.SELLER_DOCUMENTS },
  { name: 'SellerServiceability', schema: SellerServiceabilitySchema, collection: COLLECTIONS.SELLER_SERVICEABILITY },
  { name: 'Category', schema: CategorySchema, collection: COLLECTIONS.CATEGORIES },
  { name: 'Brand', schema: BrandSchema, collection: COLLECTIONS.BRANDS },
  { name: 'Product', schema: ProductSchema, collection: COLLECTIONS.PRODUCTS },
  { name: 'ProductVariant', schema: ProductVariantSchema, collection: COLLECTIONS.PRODUCT_VARIANTS },
  { name: 'ProductRevision', schema: ProductRevisionSchema, collection: COLLECTIONS.PRODUCT_REVISIONS },
  { name: 'SellerListing', schema: SellerListingSchema, collection: COLLECTIONS.SELLER_LISTINGS },
  { name: 'Inventory', schema: InventorySchema, collection: COLLECTIONS.INVENTORY },
  { name: 'InventoryReservation', schema: InventoryReservationSchema, collection: COLLECTIONS.INVENTORY_RESERVATIONS },
  { name: 'InventoryMovement', schema: InventoryMovementSchema, collection: COLLECTIONS.INVENTORY_MOVEMENTS },
  { name: 'Cart', schema: CartSchema, collection: COLLECTIONS.CARTS },
  { name: 'Wishlist', schema: WishlistSchema, collection: COLLECTIONS.WISHLISTS },
  { name: 'CheckoutSession', schema: CheckoutSessionSchema, collection: COLLECTIONS.CHECKOUT_SESSIONS },
  { name: 'Order', schema: OrderSchema, collection: COLLECTIONS.ORDERS },
  { name: 'SellerOrder', schema: SellerOrderSchema, collection: COLLECTIONS.SELLER_ORDERS },
  { name: 'OrderStatusHistory', schema: OrderStatusHistorySchema, collection: COLLECTIONS.ORDER_STATUS_HISTORY },
  { name: 'Payment', schema: PaymentSchema, collection: COLLECTIONS.PAYMENTS },
  { name: 'PaymentAttempt', schema: PaymentAttemptSchema, collection: COLLECTIONS.PAYMENT_ATTEMPTS },
  { name: 'WebhookEvent', schema: WebhookEventSchema, collection: COLLECTIONS.WEBHOOK_EVENTS },
  { name: 'Refund', schema: RefundSchema, collection: COLLECTIONS.REFUNDS },
  { name: 'CommissionRule', schema: CommissionRuleSchema, collection: COLLECTIONS.COMMISSION_RULES },
  { name: 'FinancialAccount', schema: FinancialAccountSchema, collection: COLLECTIONS.FINANCIAL_ACCOUNTS },
  { name: 'LedgerTransaction', schema: LedgerTransactionSchema, collection: COLLECTIONS.LEDGER_TRANSACTIONS },
  { name: 'LedgerEntry', schema: LedgerEntrySchema, collection: COLLECTIONS.LEDGER_ENTRIES },
  { name: 'Settlement', schema: SettlementSchema, collection: COLLECTIONS.SETTLEMENTS },
  { name: 'SettlementItem', schema: SettlementItemSchema, collection: COLLECTIONS.SETTLEMENT_ITEMS },
  { name: 'Invoice', schema: InvoiceSchema, collection: COLLECTIONS.INVOICES },
  { name: 'Shipment', schema: ShipmentSchema, collection: COLLECTIONS.SHIPMENTS },
  { name: 'ShipmentEvent', schema: ShipmentEventSchema, collection: COLLECTIONS.SHIPMENT_EVENTS },
  { name: 'ReturnRequest', schema: ReturnRequestSchema, collection: COLLECTIONS.RETURNS },
  { name: 'Dispute', schema: DisputeSchema, collection: COLLECTIONS.DISPUTES },
  { name: 'Review', schema: ReviewSchema, collection: COLLECTIONS.REVIEWS },
  { name: 'Coupon', schema: CouponSchema, collection: COLLECTIONS.COUPONS },
  { name: 'CouponRedemption', schema: CouponRedemptionSchema, collection: COLLECTIONS.COUPON_REDEMPTIONS },
  { name: 'Promotion', schema: PromotionSchema, collection: COLLECTIONS.PROMOTIONS },
  { name: 'SupportTicket', schema: SupportTicketSchema, collection: COLLECTIONS.SUPPORT_TICKETS },
  { name: 'SupportMessage', schema: SupportMessageSchema, collection: COLLECTIONS.SUPPORT_MESSAGES },
  { name: 'Notification', schema: NotificationSchema, collection: COLLECTIONS.NOTIFICATIONS },
  { name: 'Job', schema: JobSchema, collection: COLLECTIONS.JOBS },
  { name: 'OutboxEvent', schema: OutboxEventSchema, collection: COLLECTIONS.OUTBOX_EVENTS },
  { name: 'AuditLog', schema: AuditLogSchema, collection: COLLECTIONS.AUDIT_LOGS },
  { name: 'Setting', schema: SettingSchema, collection: COLLECTIONS.SETTINGS },
  { name: 'FileAsset', schema: FileAssetSchema, collection: COLLECTIONS.FILE_ASSETS },
];
