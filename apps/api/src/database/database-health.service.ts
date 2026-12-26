import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import type { AppEnv } from '../config/env.validation';

export type DatabaseHealthState = 'connected' | 'disconnected' | 'unconfigured';

export interface DatabaseHealthSnapshot {
  status: DatabaseHealthState;
  database: string;
}

@Injectable()
export class DatabaseHealthService {
  constructor(
    private readonly configService: ConfigService<AppEnv, true>,
    @Optional() @InjectConnection() private readonly connection?: Connection,
  ) {}

  getHealth(): DatabaseHealthSnapshot {
    const uri = this.configService.get('MONGODB_URI', { infer: true });
    const database = this.configService.get('MONGODB_DATABASE', { infer: true });

    if (!uri) {
      return { status: 'unconfigured', database };
    }

    const connected = this.connection?.readyState === 1;
    return {
      status: connected ? 'connected' : 'disconnected',
      database,
    };
  }

  isConfigured(): boolean {
    const uri = this.configService.get('MONGODB_URI', { infer: true });
    return Boolean(uri && uri.trim().length > 0);
  }
}
