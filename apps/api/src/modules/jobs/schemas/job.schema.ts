import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { COLLECTIONS } from '../../../database/database.constants';

export type JobDocument = HydratedDocument<Job>;

@Schema({ collection: COLLECTIONS.JOBS, timestamps: true, strict: true })
export class Job {
  @Prop({ required: true, trim: true, maxlength: 100 })
  jobType: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  payload: Record<string, unknown>;

  @Prop({
    type: String,
    enum: ['PENDING', 'PROCESSING', 'RETRY_SCHEDULED', 'COMPLETED', 'FAILED', 'DEAD_LETTER', 'CANCELLED'],
    default: 'PENDING',
  })
  status: string;

  @Prop({ default: 100, min: 1 })
  priority?: number;

  @Prop({ trim: true, uppercase: true, default: 'SANDBOX', maxlength: 20 })
  environment?: string;

  @Prop({ required: true, default: () => new Date() })
  runAt: Date;

  @Prop({ default: 0, min: 0 })
  attempts: number;

  @Prop({ default: 5, min: 1, max: 20 })
  maxAttempts: number;

  @Prop({ trim: true, maxlength: 120 })
  lockOwner?: string;

  @Prop({ trim: true, maxlength: 120 })
  leaseToken?: string;

  @Prop()
  leaseExpiresAt?: Date;

  @Prop()
  heartbeatAt?: Date;

  @Prop()
  completedAt?: Date;

  @Prop({ required: true, trim: true, maxlength: 160 })
  idempotencyKey: string;

  @Prop({ trim: true, maxlength: 500 })
  lastError?: string;
}

export const JobSchema = SchemaFactory.createForClass(Job);
JobSchema.index({ idempotencyKey: 1 }, { unique: true, name: 'uq_jobs_idempotency' });
JobSchema.index({ status: 1, runAt: 1, leaseExpiresAt: 1 }, { name: 'idx_jobs_claim_queue' });
