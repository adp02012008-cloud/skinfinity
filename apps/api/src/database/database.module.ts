import { Global, Logger, Module, OnApplicationShutdown, Optional } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { InjectConnection, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import type { AppEnv } from '../config/env.validation';
import { buildMongooseOptions, redactMongoUri } from './database.config';
import { DatabaseHealthService } from './database-health.service';
import { TransactionService } from './transaction.service';

const logger = new Logger('DatabaseModule');
const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Global()
@Module({
  imports: hasMongoUri
    ? [
        MongooseModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (configService: ConfigService<AppEnv, true>) => {
            const uri = configService.get('MONGODB_URI', { infer: true });
            const dbName = configService.get('MONGODB_DATABASE', { infer: true });
            logger.log(`Configuring MongoDB connection to ${dbName} (${redactMongoUri(uri)})`);

            return buildMongooseOptions({
              NODE_ENV: configService.get('NODE_ENV', { infer: true }),
              MONGODB_URI: uri,
              MONGODB_DATABASE: dbName,
              MONGODB_AUTO_INDEX: configService.get('MONGODB_AUTO_INDEX', { infer: true }),
            });
          },
        }),
      ]
    : [],
  providers: [DatabaseHealthService, TransactionService],
  exports: [DatabaseHealthService, TransactionService],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {
    if (!hasMongoUri) {
      logger.warn(
        'MONGODB_URI is not set. API will start in unconfigured-database mode (health liveness available; configure Atlas URI in Phase 3).',
      );
    }
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    if (this.connection && this.connection.readyState !== 0) {
      logger.log(`Closing MongoDB connection (signal: ${signal ?? 'shutdown'})`);
      await this.connection.close();
    }
  }
}
