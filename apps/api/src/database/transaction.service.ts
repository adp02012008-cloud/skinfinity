import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';

const RETRYABLE_ERROR_LABELS = ['TransientTransactionError', 'UnknownTransactionCommitResult'];
const MAX_TRANSACTION_RETRIES = 3;

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const maybeMongoError = error as { hasErrorLabel?: (label: string) => boolean };
  if (typeof maybeMongoError.hasErrorLabel !== 'function') {
    return false;
  }
  return RETRYABLE_ERROR_LABELS.some((label) => maybeMongoError.hasErrorLabel?.(label));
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
            this.logger.warn(
              `Retrying MongoDB transaction after transient error (attempt ${attempt}/${MAX_TRANSACTION_RETRIES})`,
            );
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
