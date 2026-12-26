import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import type { AuditLogDocument } from '../audit/schemas/audit-log.schema';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import {
  calculateRetryDelayMs,
  generateLeaseToken,
  isAllowedJobType,
  type AllowedJobType,
} from './job-rules';
import type { JobDocument } from './schemas/job.schema';
import type { OutboxEventDocument } from './schemas/outbox-event.schema';

@Injectable()
export class JobsService {
  constructor(
    @Optional() @InjectModel('Job') private readonly jobModel?: Model<JobDocument>,
    @Optional() @InjectModel('OutboxEvent') private readonly outboxModel?: Model<OutboxEventDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
  ) {}

  private requireDb() {
    if (!this.jobModel || !this.outboxModel || !this.notificationModel || !this.auditModel) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      jobModel: this.jobModel,
      outboxModel: this.outboxModel,
      notificationModel: this.notificationModel,
      auditModel: this.auditModel,
    };
  }

  private mapJob(doc: Record<string, unknown>) {
    return {
      id: (doc._id as Types.ObjectId).toString(),
      jobType: doc.jobType,
      status: doc.status,
      priority: doc.priority ?? 100,
      environment: doc.environment ?? 'SANDBOX',
      attempts: doc.attempts,
      maxAttempts: doc.maxAttempts,
      lockOwner: doc.lockOwner,
      leaseExpiresAt: doc.leaseExpiresAt ? (doc.leaseExpiresAt as Date).toISOString() : undefined,
      runAt: (doc.runAt as Date).toISOString(),
      completedAt: doc.completedAt ? (doc.completedAt as Date).toISOString() : undefined,
      lastError: doc.lastError,
      idempotencyKey: doc.idempotencyKey,
      createdAt: (doc.createdAt as Date).toISOString(),
      updatedAt: (doc.updatedAt as Date).toISOString(),
    };
  }

  /**
   * Idempotently enqueues a registered background job.
   * Rejects unknown job types so arbitrary executable operations can never be queued.
   */
  async enqueueJob(params: {
    jobType: AllowedJobType;
    payload: Record<string, unknown>;
    idempotencyKey: string;
    runAt?: Date;
    priority?: number;
    maxAttempts?: number;
    environment?: string;
  }) {
    const db = this.requireDb();
    if (!isAllowedJobType(params.jobType)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Unsupported job type: ${String(params.jobType)}`,
      });
    }

    const existing = await db.jobModel.findOne({ idempotencyKey: params.idempotencyKey }).lean();
    if (existing) {
      return this.mapJob(existing as unknown as Record<string, unknown>);
    }

    try {
      const created = await db.jobModel.create({
        jobType: params.jobType,
        payload: params.payload,
        idempotencyKey: params.idempotencyKey,
        status: 'PENDING',
        priority: params.priority ?? 100,
        maxAttempts: params.maxAttempts ?? 5,
        environment: params.environment ?? 'SANDBOX',
        runAt: params.runAt ?? new Date(),
      });
      return this.mapJob(created.toObject() as unknown as Record<string, unknown>);
    } catch (err) {
      if ((err as { code?: number })?.code === 11000) {
        const dup = await db.jobModel.findOne({ idempotencyKey: params.idempotencyKey }).lean();
        if (dup) return this.mapJob(dup as unknown as Record<string, unknown>);
      }
      throw err;
    }
  }

  /**
   * Atomically claims the next eligible job (or recovers an expired lease) using a
   * unique fencing `leaseToken`. Only one concurrent worker can ever hold a valid lease.
   */
  async claimNextJob(workerId: string, leaseDurationSeconds = 60, now: Date = new Date()) {
    const db = this.requireDb();
    const leaseToken = generateLeaseToken();
    const leaseExpiresAt = new Date(now.getTime() + leaseDurationSeconds * 1000);

    const claimed = await db.jobModel.findOneAndUpdate(
      {
        $or: [
          { status: { $in: ['PENDING', 'RETRY_SCHEDULED'] }, runAt: { $lte: now } },
          { status: 'PROCESSING', leaseExpiresAt: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'PROCESSING',
          lockOwner: workerId,
          leaseToken,
          leaseExpiresAt,
          heartbeatAt: now,
        },
        $inc: { attempts: 1 },
      },
      {
        new: true,
        sort: { priority: 1, runAt: 1, createdAt: 1 },
      },
    );

    if (!claimed) return null;
    return {
      ...this.mapJob(claimed.toObject() as unknown as Record<string, unknown>),
      leaseToken,
      payload: claimed.payload,
    };
  }

  /**
   * Renews lease only if the worker still holds the exact fencing `leaseToken`.
   */
  async renewLease(jobId: string, leaseToken: string, leaseDurationSeconds = 60): Promise<boolean> {
    const db = this.requireDb();
    const now = new Date();
    const updated = await db.jobModel.findOneAndUpdate(
      { _id: new Types.ObjectId(jobId), status: 'PROCESSING', leaseToken },
      { $set: { heartbeatAt: now, leaseExpiresAt: new Date(now.getTime() + leaseDurationSeconds * 1000) } },
      { new: true },
    );
    return Boolean(updated);
  }

  /**
   * Completes a job only if the caller still owns the current `leaseToken`.
   * Protects against stale workers overwriting reclaimed jobs.
   */
  async completeJob(jobId: string, leaseToken: string): Promise<boolean> {
    const db = this.requireDb();
    const updated = await db.jobModel.findOneAndUpdate(
      { _id: new Types.ObjectId(jobId), status: 'PROCESSING', leaseToken },
      {
        $set: { status: 'COMPLETED', completedAt: new Date() },
        $unset: { leaseToken: '', lockOwner: '', leaseExpiresAt: '' },
      },
      { new: true },
    );
    return Boolean(updated);
  }

  /**
   * Marks a failed job attempt with exponential backoff or moves it to DEAD_LETTER
   * when maxAttempts is exhausted. Requires matching `leaseToken`.
   */
  async failJob(jobId: string, leaseToken: string, errorMessage: string, retryable = true): Promise<string | null> {
    const db = this.requireDb();
    const existing = await db.jobModel.findOne({ _id: new Types.ObjectId(jobId), status: 'PROCESSING', leaseToken }).lean();
    if (!existing) return null; // Stale worker rejected

    const safeError = errorMessage.slice(0, 500);
    const shouldDeadLetter = !retryable || existing.attempts >= existing.maxAttempts;
    const nextStatus = shouldDeadLetter ? 'DEAD_LETTER' : 'RETRY_SCHEDULED';
    const nextRunAt = shouldDeadLetter
      ? existing.runAt
      : new Date(Date.now() + calculateRetryDelayMs({ attempt: existing.attempts }));

    await db.jobModel.updateOne(
      { _id: existing._id, status: 'PROCESSING', leaseToken },
      {
        $set: { status: nextStatus, lastError: safeError, runAt: nextRunAt },
        $unset: { leaseToken: '', lockOwner: '', leaseExpiresAt: '' },
      },
    );
    return nextStatus;
  }

  async retryDeadLetterJob(adminUserId: string, jobId: string) {
    const db = this.requireDb();
    const updated = await db.jobModel.findOneAndUpdate(
      { _id: new Types.ObjectId(jobId), status: { $in: ['FAILED', 'DEAD_LETTER'] } },
      {
        $set: { status: 'PENDING', runAt: new Date(), attempts: 0 },
        $unset: { leaseToken: '', lockOwner: '', leaseExpiresAt: '', lastError: '' },
      },
      { new: true },
    );
    if (!updated) {
      throw new ConflictException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Only FAILED or DEAD_LETTER jobs can be retried.',
      });
    }
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(adminUserId),
      actorRole: 'ADMIN',
      action: 'JOB_RETRY_REQUESTED',
      resourceType: 'jobs',
      resourceId: updated._id.toString(),
      outcome: 'SUCCESS',
    });
    return this.mapJob(updated.toObject() as unknown as Record<string, unknown>);
  }

  async cancelJob(adminUserId: string, jobId: string) {
    const db = this.requireDb();
    const updated = await db.jobModel.findOneAndUpdate(
      { _id: new Types.ObjectId(jobId), status: { $in: ['PENDING', 'RETRY_SCHEDULED'] } },
      { $set: { status: 'CANCELLED' } },
      { new: true },
    );
    if (!updated) {
      throw new ConflictException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Only PENDING or RETRY_SCHEDULED jobs can be cancelled.',
      });
    }
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(adminUserId),
      actorRole: 'ADMIN',
      action: 'JOB_CANCELLED',
      resourceType: 'jobs',
      resourceId: updated._id.toString(),
      outcome: 'SUCCESS',
    });
    return this.mapJob(updated.toObject() as unknown as Record<string, unknown>);
  }

  /**
   * Atomically claims an outbox event, enqueues its deduplicated job, and marks it PROCESSED.
   */
  async processNextOutboxEvent(workerId: string, targetJobType: AllowedJobType) {
    const db = this.requireDb();
    const now = new Date();
    const leaseToken = generateLeaseToken();
    const evt = await db.outboxModel.findOneAndUpdate(
      {
        $or: [
          { status: 'PENDING', scheduledAt: { $lte: now } },
          { status: 'PROCESSING', leaseExpiresAt: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'PROCESSING',
          lockOwner: workerId,
          leaseToken,
          leaseExpiresAt: new Date(now.getTime() + 60_000),
        },
        $inc: { attemptCount: 1 },
      },
      { new: true, sort: { scheduledAt: 1, createdAt: 1 } },
    );
    if (!evt) return null;

    await this.enqueueJob({
      jobType: targetJobType,
      payload: { eventType: evt.eventType, aggregateId: evt.aggregateId.toString(), ...evt.payload },
      idempotencyKey: `outbox:${evt._id.toString()}:${targetJobType}`,
    });

    await db.outboxModel.updateOne(
      { _id: evt._id, status: 'PROCESSING', leaseToken },
      { $set: { status: 'PROCESSED', processedAt: new Date() }, $unset: { leaseToken: '', lockOwner: '', leaseExpiresAt: '' } },
    );
    return { id: evt._id.toString(), eventType: evt.eventType, status: 'PROCESSED' };
  }

  // --- Notifications (ownership-scoped) ---

  async listUserNotifications(userId: string, page = 1, limit = 30) {
    const db = this.requireDb();
    const filter = { recipientUserId: new Types.ObjectId(userId) };
    const skip = (page - 1) * limit;
    const [items, total, unreadCount] = await Promise.all([
      db.notificationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.notificationModel.countDocuments(filter),
      db.notificationModel.countDocuments({ ...filter, isRead: false }),
    ]);
    return {
      items: items.map((n) => ({
        id: n._id.toString(),
        notificationType: n.notificationType,
        title: n.title,
        message: n.message,
        resourceType: n.resourceType,
        resourceId: n.resourceId?.toString(),
        isRead: n.isRead,
        readAt: n.readAt?.toISOString(),
        createdAt: (n as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
      unreadCount,
      page,
      limit,
    };
  }

  async markNotificationRead(userId: string, notificationId: string) {
    const db = this.requireDb();
    const updated = await db.notificationModel.findOneAndUpdate(
      { _id: new Types.ObjectId(notificationId), recipientUserId: new Types.ObjectId(userId) },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true },
    );
    if (!updated) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Notification not found.' });
    return { id: updated._id.toString(), isRead: true };
  }

  async markAllNotificationsRead(userId: string) {
    const db = this.requireDb();
    const res = await db.notificationModel.updateMany(
      { recipientUserId: new Types.ObjectId(userId), isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    );
    return { updatedCount: res.modifiedCount };
  }

  // --- Admin Monitoring ---

  async getJobsSummary() {
    const db = this.requireDb();
    const [pending, processing, retryScheduled, completed, failed, deadLetter, outboxPending] = await Promise.all([
      db.jobModel.countDocuments({ status: 'PENDING' }),
      db.jobModel.countDocuments({ status: 'PROCESSING' }),
      db.jobModel.countDocuments({ status: 'RETRY_SCHEDULED' }),
      db.jobModel.countDocuments({ status: 'COMPLETED' }),
      db.jobModel.countDocuments({ status: 'FAILED' }),
      db.jobModel.countDocuments({ status: 'DEAD_LETTER' }),
      db.outboxModel.countDocuments({ status: 'PENDING' }),
    ]);
    return { pending, processing, retryScheduled, completed, failed, deadLetter, outboxPending };
  }

  async listAdminJobs(page = 1, limit = 30, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.jobModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.jobModel.countDocuments(filter),
    ]);
    return {
      items: docs.map((d) => this.mapJob(d as unknown as Record<string, unknown>)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async listAdminOutbox(page = 1, limit = 30) {
    const db = this.requireDb();
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.outboxModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.outboxModel.countDocuments(),
    ]);
    return {
      items: docs.map((e) => ({
        id: e._id.toString(),
        eventType: e.eventType,
        aggregateType: e.aggregateType,
        aggregateId: e.aggregateId.toString(),
        status: e.status,
        attemptCount: e.attemptCount,
        scheduledAt: e.scheduledAt.toISOString(),
        processedAt: e.processedAt?.toISOString(),
      })),
      total,
      page,
      limit,
    };
  }
}
