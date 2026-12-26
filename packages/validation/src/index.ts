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
