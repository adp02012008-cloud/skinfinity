import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

const RETRYABLE_ERROR_LABELS = ['TransientTransactionError', 'UnknownTransactionCommitResult'];
const MAX_TRANSACTION_RETRIES = 8;

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const maybeMongoError = error as { hasErrorLabel?: (label: string) => boolean; code?: number };
  if (maybeMongoError.code === 112) {
    return true;
  }
  if (typeof maybeMongoError.hasErrorLabel === 'function') {
    return RETRYABLE_ERROR_LABELS.some((label) => maybeMongoError.hasErrorLabel?.(label));
  }
  return false;
}

function getRetryDelayMs(attempt: number): number {
  const base = Math.min(350, 15 * Math.pow(2, attempt - 1));
  return base + Math.floor(Math.random() * 40);
}

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(@Optional() @InjectConnection() private readonly connection?: Connection) {}

  async runInTransaction<T>(operation: (session: ClientSession) => Promise<T>): Promise<T> {
    if (!this.connection || this.connection.readyState !== 1) {
      throw new Error('Database connection is not ready for transactions');
    }

    const session = await this.connection.startSession();
    try {
      let attempt = 0;
      while (attempt < MAX_TRANSACTION_RETRIES) {
        attempt += 1;
        session.startTransaction({
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        });

        try {
          const result = await operation(session);
          await session.commitTransaction();
          return result;
        } catch (error) {
          if (session.inTransaction()) {
            await session.abortTransaction();
          }

          if (attempt < MAX_TRANSACTION_RETRIES && isRetryableError(error)) {
            const delayMs = getRetryDelayMs(attempt);
            this.logger.warn(
              `Retrying MongoDB transaction after transient error (attempt ${attempt}/${MAX_TRANSACTION_RETRIES}, backoff ${delayMs}ms)`,
            );
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            continue;
          }

          throw error;
        }
      }

      throw new Error('MongoDB transaction exceeded maximum retry attempts');
    } finally {
      await session.endSession();
    }
  }
}
