import { z } from 'zod';

export const emailSchema = z.string().trim().email('Enter a valid email address').max(254);

// NIST/OWASP passphrase-friendly password rules (min 15 chars, allows spaces, no silent truncation)
export const passwordSchema = z
  .string()
  .min(15, 'Password must be at least 15 characters long')
  .max(128, 'Password must not exceed 128 characters');

export const loginPasswordSchema = z
  .string()
  .min(1, 'Password is required')
  .max(128, 'Password is too long');

export const indianPinCodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian PIN code');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: emailSchema,
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms and conditions' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: loginPasswordSchema,
    newPassword: passwordSchema,
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  });

export const sellerRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Owner name is required').max(120).optional(),
  email: emailSchema.optional(),
  password: passwordSchema.optional(),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  businessName: z.string().trim().min(2, 'Business name is required').max(160),
  storeName: z.string().trim().min(2, 'Store name is required').max(120),
  businessType: z
    .enum(['INDIVIDUAL', 'PROPRIETORSHIP', 'PARTNERSHIP', 'LLP', 'PRIVATE_LIMITED', 'OTHER'])
    .default('INDIVIDUAL'),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the seller terms' }),
  }),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
});

export const addressSchema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  district: z.string().trim().max(80).optional(),
  state: z.string().trim().min(2).max(80),
  pinCode: indianPinCodeSchema,
  country: z.string().trim().length(2).default('IN'),
  addressType: z.enum(['HOME', 'WORK', 'OTHER']).default('HOME'),
  isDefault: z.boolean().default(false),
});

export const mfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type SellerRegisterInput = z.infer<typeof sellerRegisterSchema>;
export type AddressInput = z.infer<typeof addressSchema>;

// --- Phase 10: Commerce Engine Validation ---

export const addToCartSchema = z.object({
  listingId: z.string().trim().min(12, 'Valid listing ID is required'),
  quantity: z.coerce.number().int().min(1, 'Minimum quantity is 1').max(20, 'Maximum 20 units per item'),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1, 'Minimum quantity is 1').max(20, 'Maximum 20 units per item'),
});

export const applyCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Enter a valid coupon code')
    .max(40, 'Coupon code is too long'),
});

export const checkoutQuoteSchema = z.object({
  addressId: z.string().trim().min(12, 'Select a delivery address'),
  selectedListingIds: z.array(z.string().trim().min(12)).optional(),
  couponCode: z.string().trim().toUpperCase().max(40).optional(),
  buyNowItem: z
    .object({
      listingId: z.string().trim().min(12),
      quantity: z.coerce.number().int().min(1).max(20),
    })
    .optional(),
});

export const placeOrderSchema = z.object({
  sessionId: z.string().trim().min(12, 'Valid checkout session ID is required'),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a brief cancellation reason').max(500),
});

export const sellerRejectOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a rejection reason').max(500),
});

export const simulatePaymentSchema = z.object({
  outcome: z.enum([
    'SIMULATED_SUCCESS',
    'SIMULATED_FAILURE',
    'SIMULATED_PENDING',
    'SIMULATED_TIMEOUT',
  ]),
});

export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type ApplyCouponInput = z.infer<typeof applyCouponSchema>;
export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type SellerRejectOrderInput = z.infer<typeof sellerRejectOrderSchema>;
export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;

// --- Phase 11: Payments, Refunds & Settlements Validation ---

export const verifyPaymentSchema = z.object({
  providerOrderId: z.string().trim().min(4).max(120),
  providerPaymentId: z.string().trim().min(4).max(120),
  signature: z.string().trim().min(16).max(256),
});

export const createRefundSchema = z.object({
  paymentId: z.string().trim().min(12),
  sellerOrderId: z.string().trim().min(12).optional(),
  amountPaise: z.coerce.number().int().positive('Refund amount must be positive integer paise'),
  reason: z.string().trim().min(3).max(400),
});

export const createSettlementSchema = z.object({
  sellerId: z.string().trim().min(12),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
});

export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type CreateRefundInput = z.infer<typeof createRefundSchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;

// --- Phase 12: Seller-Managed Delivery & Shipments Validation ---

export const safeTrackingUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (url) => url.startsWith('https://'),
    'Tracking URL must use HTTPS (no javascript:, data:, or file: links)',
  )
  .optional()
  .or(z.literal(''));

export const createShipmentSchema = z.object({
  shippingMethod: z.enum(['SELF_DELIVERY', 'LOCAL_DELIVERY', 'COURIER']).default('SELF_DELIVERY'),
  courierName: z.string().trim().max(120).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  trackingUrl: safeTrackingUrlSchema,
  items: z
    .array(
      z.object({
        listingId: z.string().trim().min(12),
        quantity: z.coerce.number().int().min(1).max(100),
      }),
    )
    .min(1, 'Select at least one item to ship'),
  estimatedDeliveryAt: z.string().datetime().optional(),
});

export const trackingEventSchema = z.object({
  status: z.enum(['IN_TRANSIT', 'OUT_FOR_DELIVERY']),
  description: z.string().trim().min(3).max(400),
});

export const reportDeliveryFailureSchema = z.object({
  reason: z.enum([
    'CUSTOMER_UNAVAILABLE',
    'INCORRECT_ADDRESS',
    'CUSTOMER_REFUSED',
    'COURIER_DELAY',
    'DELIVERY_AREA_UNAVAILABLE',
    'PACKAGE_DAMAGED',
    'PACKAGE_LOST',
    'OTHER',
  ]),
  notes: z.string().trim().max(400).optional(),
});

export const reportDeliveryIssueSchema = z.object({
  description: z.string().trim().min(5, 'Describe the delivery issue').max(500),
});

export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type TrackingEventInput = z.infer<typeof trackingEventSchema>;
export type ReportDeliveryFailureInput = z.infer<typeof reportDeliveryFailureSchema>;
export type ReportDeliveryIssueInput = z.infer<typeof reportDeliveryIssueSchema>;

// --- Phase 13: Returns, Support & Disputes Validation ---

export const createReturnSchema = z.object({
  sellerOrderId: z.string().trim().min(12),
  itemRef: z.string().trim().min(4),
  quantity: z.coerce.number().int().min(1).max(100),
  reason: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
});

export const inspectReturnSchema = z.object({
  receivedQuantity: z.coerce.number().int().min(0).max(100),
  sellableQuantity: z.coerce.number().int().min(0).max(100),
  unsellableQuantity: z.coerce.number().int().min(0).max(100),
  inspectionOutcome: z.enum([
    'SELLABLE',
    'OPENED_BUT_SELLABLE',
    'DAMAGED',
    'DEFECTIVE',
    'WRONG_ITEM_RETURNED',
    'MISSING_ITEM',
    'UNSELLABLE',
    'REQUIRES_ADMIN_REVIEW',
  ]),
  notes: z.string().trim().max(600).optional(),
});

export const createSupportTicketSchema = z.object({
  category: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(3000),
  orderId: z.string().trim().min(12).optional(),
});

export const createSupportMessageSchema = z.object({
  content: z.string().trim().min(1).max(3000),
});

export const createDisputeSchema = z.object({
  sellerOrderId: z.string().trim().min(12),
  category: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(2000),
});

export type CreateReturnInput = z.infer<typeof createReturnSchema>;
export type InspectReturnInput = z.infer<typeof inspectReturnSchema>;
export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type CreateSupportMessageInput = z.infer<typeof createSupportMessageSchema>;
export type CreateDisputeInput = z.infer<typeof createDisputeSchema>;
