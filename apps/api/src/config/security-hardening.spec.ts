import { resolveAllowedCorsOrigins, validateEnv } from './env.validation';

describe('Phase 16 Environment & Security Hardening', () => {
  const validProdBase = {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/skinfinity',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    PAYMENT_MODE: 'sandbox',
    ENABLE_PAYMENT_SIMULATOR: 'false',
  };

  it('rejects ENABLE_PAYMENT_SIMULATOR=true in NODE_ENV=production', () => {
    expect(() =>
      validateEnv({
        ...validProdBase,
        ENABLE_PAYMENT_SIMULATOR: 'true',
      }),
    ).toThrow(/ENABLE_PAYMENT_SIMULATOR/);
  });

  it('rejects weak JWT secrets or missing MONGODB_URI in production', () => {
    expect(() =>
      validateEnv({
        ...validProdBase,
        MONGODB_URI: '',
      }),
    ).toThrow(/MONGODB_URI/);

    expect(() =>
      validateEnv({
        ...validProdBase,
        JWT_ACCESS_SECRET: 'short',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);

    expect(() =>
      validateEnv({
        ...validProdBase,
        JWT_REFRESH_SECRET: 'short',
      }),
    ).toThrow(/JWT_REFRESH_SECRET/);
  });

  it('rejects live Razorpay key IDs when PAYMENT_MODE=sandbox', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        PAYMENT_MODE: 'sandbox',
        RAZORPAY_KEY_ID: 'rzp_live_1234567890',
      }),
    ).toThrow(/rzp_test_/);

    const parsed = validateEnv({
      NODE_ENV: 'development',
      PAYMENT_MODE: 'sandbox',
      RAZORPAY_KEY_ID: 'rzp_test_1234567890',
    });
    expect(parsed.PAYMENT_MODE).toBe('sandbox');
    expect(parsed.RAZORPAY_KEY_ID).toBe('rzp_test_1234567890');
  });

  it('rejects ENABLE_LIVE_PAYMENTS=true unless PAYMENT_MODE=live', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        PAYMENT_MODE: 'sandbox',
        ENABLE_LIVE_PAYMENTS: 'true',
      }),
    ).toThrow(/ENABLE_LIVE_PAYMENTS/);
  });

  it('deduplicates allowed CORS origins without adding wildcards', () => {
    const origins = resolveAllowedCorsOrigins({
      BUYER_WEB_URL: 'http://localhost:5173',
      SELLER_WEB_URL: 'http://localhost:5174',
      ADMIN_WEB_URL: 'http://localhost:5175',
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173, https://preview.example.com',
    });
    expect(origins).toEqual([
      'http://localhost:5173',
      'https://preview.example.com',
      'http://localhost:5174',
      'http://localhost:5175',
    ]);
    expect(origins).not.toContain('*');
  });
});
