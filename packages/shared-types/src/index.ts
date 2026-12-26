export type EntityId = string;

export type UserRole = 'buyer' | 'seller' | 'admin';

export type PortalContext = 'BUYER' | 'SELLER' | 'ADMIN';

export type AccountStatus =
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'DEACTIVATED'
  | 'DELETION_PENDING'
  | 'DELETED';

export interface SellerMembershipSummary {
  sellerId: string;
  storeName: string;
  storeSlug: string;
  sellerRole: 'SELLER_OWNER' | 'SELLER_MANAGER' | 'SELLER_STAFF';
  verificationStatus: 'DRAFT' | 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
}

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  roles: string[];
  permissions: string[];
  accountStatus: AccountStatus;
  emailVerified: boolean;
  mfaEnabled: boolean;
  sellerMemberships?: SellerMembershipSummary[];
}

export interface AuthSessionResponse {
  user: AuthenticatedUser;
  accessToken: string;
  expiresInSeconds: number;
  portalContext: PortalContext;
  mfaRequired?: boolean;
  mfaEnrollmentRequired?: boolean;
  mfaChallengeToken?: string;
}

export interface SessionSummary {
  id: string;
  portalContext: PortalContext;
  deviceInfo?: string;
  lastActivityAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface HealthResponse {
  status: 'ok';
  service: string;
}

export interface ReadinessResponse {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'disconnected' | 'unconfigured';
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  requestId?: string;
  timestamp?: string;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
  code?: string;
  requestId?: string;
  timestamp?: string;
  path?: string;
}

// --- Phase 10: Commerce Engine Shared Contracts ---

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PARTIALLY_FULFILLED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PARTIALLY_CANCELLED';

export type SellerOrderStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'ACCEPTED'
  | 'PACKING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'FAILED';

export type SimulatedPaymentOutcome =
  | 'SIMULATED_SUCCESS'
  | 'SIMULATED_FAILURE'
  | 'SIMULATED_PENDING'
  | 'SIMULATED_TIMEOUT';

export type InventoryReservationStatus =
  | 'ACTIVE'
  | 'CONFIRMED'
  | 'RELEASED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface CheckoutAddress {
  id: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  district?: string;
  state: string;
  pinCode: string;
  country: string;
  addressType: 'HOME' | 'WORK' | 'OTHER';
  isDefault: boolean;
}

export interface CartItem {
  listingId: string;
  productId: string;
  variantId: string | null;
  sellerId: string;
  sellerName: string;
  sellerSlug?: string;
  productTitle: string;
  productSlug: string;
  imageUrl?: string | null;
  variantLabel?: string | null;
  sellerSku?: string;
  quantity: number;
  unitSellingPricePaise: number;
  unitMrpPaise: number;
  lineSubtotalPaise: number;
  availableQuantity: number;
  isEligible: boolean;
  unavailableReason?: string;
  currency: string;
  addedAt: string;
}

export interface CartSellerGroup {
  sellerId: string;
  sellerName: string;
  sellerSlug?: string;
  items: CartItem[];
  subtotalPaise: number;
  eligibleItemCount: number;
}

export interface CouponResult {
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  discountAmountPaise: number;
  eligibleSubtotalPaise: number;
  fundingSource: 'MARKETPLACE' | 'SELLER';
  valid: boolean;
  message?: string;
}

export interface CartSummary {
  itemCount: number;
  eligibleItemCount: number;
  subtotalPaise: number;
  discountPaise: number;
  estimatedTotalPaise: number;
  currency: string;
}

export interface Cart {
  id: string | null;
  buyerId: string;
  items: CartItem[];
  sellerGroups: CartSellerGroup[];
  appliedCoupon: CouponResult | null;
  summary: CartSummary;
}

export interface SellerOrderGroup {
  sellerId: string;
  sellerName: string;
  serviceable: boolean;
  serviceabilityMessage?: string;
  estimatedMinDays: number | null;
  estimatedMaxDays: number | null;
  items: CartItem[];
  subtotalPaise: number;
  allocatedDiscountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export interface CheckoutQuote {
  sessionId: string;
  status: string;
  expiresAt: string;
  currency: string;
  address: CheckoutAddress;
  sellerGroups: SellerOrderGroup[];
  appliedCoupon: CouponResult | null;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  hasUnserviceableItems: boolean;
  hasUnavailableItems: boolean;
  taxPolicyNote: string;
}

export interface CheckoutSession {
  id: string;
  buyerId: string;
  status: string;
  expiresAt: string;
  orderId?: string;
  pricingSnapshot: Record<string, unknown>;
  addressSnapshot: Record<string, unknown>;
  cartSnapshot: Record<string, unknown>;
}

export interface OrderItemSnapshot {
  listingId: string;
  productId: string;
  variantId: string | null;
  sellerId: string;
  sellerName: string;
  productTitle: string;
  productSlug?: string;
  imageUrl?: string | null;
  variantLabel?: string | null;
  sellerSku?: string;
  quantity: number;
  unitSellingPricePaise: number;
  unitMrpPaise: number;
  lineSubtotalPaise: number;
  allocatedDiscountPaise: number;
  taxPaise: number;
  lineTotalPaise: number;
  returnWindowDays?: number;
}

export interface SellerOrder {
  id: string;
  parentOrderId: string;
  sellerOrderNumber: string;
  sellerId: string;
  sellerName?: string;
  buyerId: string;
  itemSnapshots: OrderItemSnapshot[];
  subtotalPaise: number;
  allocatedDiscountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  commissionPaise?: number;
  commissionBasisPoints?: number;
  sellerPayablePaise?: number;
  currency: string;
  orderStatus: SellerOrderStatus;
  paymentStatus?: PaymentStatus;
  deliveryAddressSnapshot?: Record<string, unknown>;
  cancellationReason?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderHistoryEvent {
  id: string;
  entityType: 'ORDER' | 'SELLER_ORDER';
  entityId: string;
  previousStatus?: string;
  newStatus: string;
  changedBy?: string;
  reason?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  buyerId: string;
  contactSnapshot: Record<string, unknown>;
  deliveryAddressSnapshot: Record<string, unknown>;
  itemSnapshots: OrderItemSnapshot[];
  currency: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  isSimulatedOrder?: boolean;
  sellerOrders?: SellerOrder[];
  history?: OrderHistoryEvent[];
  cancellationReason?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryReservation {
  id: string;
  reservationKey: string;
  buyerId: string;
  checkoutSessionId?: string;
  orderId?: string;
  sellerId: string;
  listingId: string;
  reservedQuantity: number;
  status: InventoryReservationStatus;
  expiresAt: string;
  releasedAt?: string;
  confirmedAt?: string;
  createdAt: string;
}

// --- Phase 11: Payments, Commission, Ledger & Settlement Contracts ---

export type PaymentEnvironment = 'SIMULATED' | 'SANDBOX' | 'LIVE';

export type SettlementStatus =
  | 'DRAFT'
  | 'ELIGIBLE'
  | 'APPROVED'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'ON_HOLD';

export type RefundStatus = 'REQUESTED' | 'PROCESSING' | 'PROCESSED' | 'FAILED' | 'CANCELLED';

export interface PaymentSummary {
  id: string;
  parentOrderId: string;
  buyerId: string;
  provider: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountPaise: number;
  currency: string;
  methodCategory: string;
  status: string;
  verified: boolean;
  paidAt?: string;
  createdAt: string;
}

export interface PaymentVerificationResult {
  orderId: string;
  paymentId: string;
  status: string;
  verified: boolean;
  amountPaise: number;
  currency: string;
}

export interface LedgerEntrySummary {
  id: string;
  ledgerTransactionId: string;
  financialAccountId: string;
  accountCode?: string;
  sellerId: string | null;
  direction: 'DEBIT' | 'CREDIT';
  amountPaise: number;
  currency: string;
  createdAt: string;
}

export interface LedgerTransactionSummary {
  id: string;
  transactionRef: string;
  transactionType: string;
  orderId?: string;
  sellerOrderId?: string;
  paymentId?: string;
  refundId?: string;
  settlementId?: string;
  currency: string;
  description: string;
  entries?: LedgerEntrySummary[];
  createdAt: string;
}

export interface SellerEarningsSummary {
  sellerId: string;
  currency: string;
  grossEligibleSalesPaise: number;
  commissionPaise: number;
  refundAdjustmentsPaise: number;
  payableBalancePaise: number;
  heldAmountPaise: number;
  settledAmountPaise: number;
  isTestMode: boolean;
}

export interface SettlementSummary {
  id: string;
  sellerId: string;
  settlementRef: string;
  periodStart: string;
  periodEnd: string;
  grossEligibleSalesPaise: number;
  commissionPaise: number;
  refundAdjustmentsPaise: number;
  otherAdjustmentsPaise: number;
  netPayablePaise: number;
  currency: string;
  status: SettlementStatus;
  providerTransferRef?: string;
  processedAt?: string;
  createdAt: string;
}

export interface RefundSummary {
  id: string;
  orderId: string;
  sellerOrderId?: string;
  paymentId: string;
  amountPaise: number;
  currency: string;
  reason: string;
  providerRefundId?: string;
  status: RefundStatus;
  processedAt?: string;
  createdAt: string;
}

export interface ReconciliationIssue {
  type: 'UNBALANCED_LEDGER' | 'CAPTURED_WITHOUT_LEDGER' | 'FAILED_WEBHOOK' | 'PENDING_PAYMENT_OVERDUE';
  entityId: string;
  message: string;
  severity: 'WARNING' | 'CRITICAL';
}

// --- Phase 12: Seller-Managed Delivery, Shipments & Tracking Contracts ---

export type DeliveryMethod = 'SELF_DELIVERY' | 'LOCAL_DELIVERY' | 'COURIER';

export type ShipmentStatus =
  | 'PENDING'
  | 'PACKING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'RETURNED'
  | 'CANCELLED';

export type DeliveryConfirmationStatus =
  | 'UNCONFIRMED'
  | 'SELLER_MARKED'
  | 'BUYER_CONFIRMED'
  | 'ADMIN_VERIFIED'
  | 'DISPUTED';

export type TrackingEventSource =
  | 'SELLER_REPORTED'
  | 'BUYER_CONFIRMED'
  | 'ADMIN_VERIFIED'
  | 'PROVIDER_VERIFIED'
  | 'SYSTEM_GENERATED';

export interface ShipmentItemSummary {
  listingId: string;
  productTitle: string;
  quantity: number;
}

export interface TrackingEventSummary {
  id: string;
  shipmentId: string;
  status: string;
  description: string;
  source: TrackingEventSource;
  eventAt: string;
  createdAt: string;
}

export interface ShipmentSummary {
  id: string;
  shipmentNumber?: string;
  sellerOrderId: string;
  parentOrderId?: string;
  sellerId: string;
  buyerId?: string;
  items: ShipmentItemSummary[];
  shippingMethod: DeliveryMethod;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  status: ShipmentStatus;
  deliveryConfirmationStatus: DeliveryConfirmationStatus;
  dispatchedAt?: string;
  estimatedDeliveryAt?: string;
  deliveredAt?: string;
  deliveryConfirmedAt?: string;
  failureReason?: string;
  attemptCount?: number;
  rtoStatus?: 'NONE' | 'INITIATED' | 'IN_TRANSIT' | 'RECEIVED';
  issueDescription?: string;
  deliveryProofAssetId?: string;
  events?: TrackingEventSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryDashboardMetrics {
  totalShipments: number;
  awaitingDispatch: number;
  inTransit: number;
  sellerReportedDelivered: number;
  buyerConfirmedDelivered: number;
  failedDeliveries: number;
  disputedDeliveries: number;
  returnToOrigin: number;
}

// --- Phase 13: Returns, Support Tickets & Disputes Contracts ---

export type ReturnStatus =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'PICKUP_SCHEDULED'
  | 'RECEIVED'
  | 'INSPECTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_USER' | 'RESOLVED' | 'CLOSED';

export type DisputeStatus = 'OPEN' | 'IN_REVIEW' | 'AWAITING_INFO' | 'RESOLVED' | 'CLOSED';

export interface ReturnRequestSummary {
  id: string;
  returnNumber?: string;
  buyerId: string;
  sellerId?: string;
  parentOrderId: string;
  sellerOrderId: string;
  itemRef: string;
  quantity: number;
  approvedQuantity?: number;
  receivedQuantity?: number;
  sellableQuantity?: number;
  unsellableQuantity?: number;
  inspectionOutcome?: string;
  restocked?: boolean;
  reason: string;
  description?: string;
  status: ReturnStatus;
  pickupScheduledAt?: string;
  reverseCourierName?: string;
  reverseTrackingNumber?: string;
  resolutionDetails?: string;
  requestedAt: string;
  reviewedAt?: string;
  receivedAt?: string;
  inspectedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessageSummary {
  id: string;
  ticketId: string;
  senderId: string;
  content: string;
  isInternalNote: boolean;
  createdAt: string;
}

export interface SupportTicketSummary {
  id: string;
  ticketNumber: string;
  createdByUserId: string;
  contextRole: 'BUYER' | 'SELLER';
  orderId?: string;
  category: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  subject: string;
  description: string;
  assignedAdminId?: string;
  status: SupportTicketStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DisputeSummary {
  id: string;
  disputeNumber: string;
  buyerId: string;
  sellerId: string;
  sellerOrderId: string;
  category: string;
  description: string;
  assignedAdminId?: string;
  status: DisputeStatus;
  resolution?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}
