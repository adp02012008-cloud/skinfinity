import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../config/env.validation';

/**
 * Placeholder database status service for Phase 2.
 * Mongoose connection and schemas will be wired in Phase 3.
 */
@Injectable()
export class DatabaseStatusService {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  isConfigured(): boolean {
    const uri = this.configService.get('MONGODB_URI', { infer: true });
    return Boolean(uri && uri.trim().length > 0);
  }
}
