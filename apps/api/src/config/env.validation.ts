import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_NAME: z.string().trim().min(1).default('Skinfinity'),
    APP_VERSION: z.string().trim().min(1).default('0.1.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    API_PREFIX: z.string().trim().min(1).default('api/v1'),

    MONGODB_URI: z.string().trim().optional().default(''),
    MONGODB_DATABASE: z.string().trim().min(1).default('skinfinity_dev'),
    MONGODB_TEST_URI: z.string().trim().optional().default(''),
    MONGODB_AUTO_INDEX: z
      .enum(['true', 'false'])
      .optional()
      .default('true')
      .transform((value) => value === 'true'),

    BUYER_WEB_URL: z.string().url().default('http://localhost:5173'),
    SELLER_WEB_URL: z.string().url().default('http://localhost:5174'),
    ADMIN_WEB_URL: z.string().url().default('http://localhost:5175'),
    CORS_ALLOWED_ORIGINS: z.string().trim().optional().default(''),

    JWT_ACCESS_SECRET: z.string().trim().optional().default(''),
    JWT_REFRESH_SECRET: z.string().trim().optional().default(''),
    JWT_ACCESS_EXPIRY: z.string().trim().default('15m'),
    JWT_REFRESH_EXPIRY: z.string().trim().default('7d'),
    MFA_ENCRYPTION_KEY: z.string().trim().optional().default(''),
    AUTH_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    AUTH_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(100),

    MAX_REQUEST_BODY_MB: z.coerce.number().positive().max(10).default(1),
    MAX_IMAGE_UPLOAD_MB: z.coerce.number().positive().max(20).default(2),
    MAX_DOCUMENT_UPLOAD_MB: z.coerce.number().positive().max(25).default(5),

    STORAGE_WARNING_INFO_PCT: z.coerce.number().min(1).max(99).default(60),
    STORAGE_WARNING_HIGH_PCT: z.coerce.number().min(1).max(99).default(80),
    STORAGE_WARNING_CRITICAL_PCT: z.coerce.number().min(1).max(100).default(90),

    CART_MAX_ITEMS: z.coerce.number().int().min(1).max(200).default(50),
    CART_MAX_QUANTITY_PER_ITEM: z.coerce.number().int().min(1).max(100).default(20),
    CHECKOUT_QUOTE_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
    INVENTORY_RESERVATION_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    PAYMENT_PROVIDER: z.enum(['simulated', 'razorpay']).default('simulated'),
    PAYMENT_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
    ENABLE_PAYMENT_SIMULATOR: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    ENABLE_LIVE_PAYMENTS: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    ENABLE_LIVE_SETTLEMENTS: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    ENABLE_SANDBOX_REFUNDS: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    ENABLE_SANDBOX_TRANSFERS: z
      .enum(['true', 'false'])
      .optional()
      .default('false')
      .transform((value) => value === 'true'),
    RAZORPAY_KEY_ID: z.string().trim().optional().default(''),
    RAZORPAY_KEY_SECRET: z.string().trim().optional().default(''),
    RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional().default(''),
    PAYMENT_RECONCILIATION_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
    ORDER_CURRENCY: z.string().trim().length(3).default('INR'),
    INVENTORY_EXPIRY_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),

    LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).default('debug'),
    SWAGGER_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .default('true')
      .transform((value) => value === 'true'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.MONGODB_URI) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MONGODB_URI'],
          message: 'MONGODB_URI is required in production',
        });
      }
      if (data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters in production',
        });
      }
      if (data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be at least 32 characters in production',
        });
      }
      if (data.ENABLE_PAYMENT_SIMULATOR) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ENABLE_PAYMENT_SIMULATOR'],
          message: 'ENABLE_PAYMENT_SIMULATOR must never be enabled in production',
        });
      }
    }
    if (data.ENABLE_LIVE_PAYMENTS && data.PAYMENT_MODE !== 'live') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ENABLE_LIVE_PAYMENTS'],
        message: 'ENABLE_LIVE_PAYMENTS requires PAYMENT_MODE=live',
      });
    }
    if (data.PAYMENT_MODE === 'sandbox' && data.RAZORPAY_KEY_ID && !data.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RAZORPAY_KEY_ID'],
        message: 'In sandbox mode, RAZORPAY_KEY_ID must use a test key starting with rzp_test_',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}

export function resolveAllowedCorsOrigins(env: Pick<AppEnv, 'BUYER_WEB_URL' | 'SELLER_WEB_URL' | 'ADMIN_WEB_URL' | 'CORS_ALLOWED_ORIGINS'>): string[] {
  const configured = env.CORS_ALLOWED_ORIGINS
    ? env.CORS_ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
    : [];
  const defaults = [env.BUYER_WEB_URL, env.SELLER_WEB_URL, env.ADMIN_WEB_URL];
  return Array.from(new Set([...configured, ...defaults]));
}
