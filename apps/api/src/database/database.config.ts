import type { MongooseModuleOptions } from '@nestjs/mongoose';
import type { AppEnv } from '../config/env.validation';

/**
 * Redacts credentials inside a MongoDB connection URI for safe logging.
 */
export function redactMongoUri(uri: string): string {
  if (!uri) {
    return '(not configured)';
  }
  return uri.replace(/:\/\/([^:@/]+):([^@/]+)@/, '://***:***@');
}

export function buildMongooseOptions(env: Pick<AppEnv, 'NODE_ENV' | 'MONGODB_URI' | 'MONGODB_DATABASE' | 'MONGODB_AUTO_INDEX'>): MongooseModuleOptions {
  const autoIndex = env.NODE_ENV === 'production' ? false : env.MONGODB_AUTO_INDEX;

  return {
    uri: env.MONGODB_URI,
    dbName: env.MONGODB_DATABASE,
    autoIndex,
    autoCreate: env.NODE_ENV !== 'production',
    maxPoolSize: 10,
    minPoolSize: 1,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    retryWrites: true,
    w: 'majority',
  };
}
