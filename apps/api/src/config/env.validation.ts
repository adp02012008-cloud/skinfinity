import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  API_PREFIX: z.string().trim().min(1).default('api/v1'),
  BUYER_WEB_URL: z.string().url().default('http://localhost:5173'),
  SELLER_WEB_URL: z.string().url().default('http://localhost:5174'),
  ADMIN_WEB_URL: z.string().url().default('http://localhost:5175'),
  // Optional during Phase 2 standalone health-check demonstration.
  // MongoDB Atlas connection and schemas are configured in Phase 3.
  MONGODB_URI: z.string().trim().optional().default(''),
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
