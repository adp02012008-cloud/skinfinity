import '../src/config/load-env';
import mongoose, { Types } from 'mongoose';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { ALLOWED_JOB_TYPES } from '../src/modules/jobs/job-rules';
import { JobSchema } from '../src/modules/jobs/schemas/job.schema';
import { OutboxEventSchema } from '../src/modules/jobs/schemas/outbox-event.schema';
import { NotificationSchema } from '../src/modules/notifications/schemas/notification.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Batch F5 — Background Jobs, Leases, Fencing, Outbox & Notifications', () => {
  const runId = `f5-${Date.now().toString(36)}`;
  let conn: mongoose.Connection;
  let jobs: JobsService;

  const models: Record<string, mongoose.Model<Record<string, unknown>>> = {};
  const createdJobIds: Types.ObjectId[] = [];
  const createdOutboxIds: Types.ObjectId[] = [];
  const createdUserIds: Types.ObjectId[] = [];
  const adminUserId = new Types.ObjectId();

  beforeAll(async () => {
    conn = await mongoose
      .createConnection(testUri!, {
        dbName: 'skinfinity_test',
        serverSelectionTimeoutMS: 10000,
      })
      .asPromise();

    // MANDATORY SAFETY GUARD
    if (conn.db?.databaseName !== 'skinfinity_test') {
      throw new Error(`ABORTING F5 TESTS: expected skinfinity_test, got ${conn.db?.databaseName}`);
    }

    const m = (name: string, schema: mongoose.Schema, collection: string) => {
      models[name] = conn.model<Record<string, unknown>>(name, schema, collection);
      return models[name];
    };

    jobs = new JobsService(
      m('Job', JobSchema, COLLECTIONS.JOBS) as never,
      m('OutboxEvent', OutboxEventSchema, COLLECTIONS.OUTBOX_EVENTS) as never,
      m('Notification', NotificationSchema, COLLECTIONS.NOTIFICATIONS) as never,
      m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS) as never,
    );
  }, 30000);

  afterAll(async () => {
    if (!conn) return;
    try {
      if (conn.db?.databaseName === 'skinfinity_test') {
        await Promise.all([
          models.Job.deleteMany({
            $or: [{ _id: { $in: createdJobIds } }, { idempotencyKey: { $regex: `^${runId}` } }],
          }),
          models.OutboxEvent.deleteMany({ _id: { $in: createdOutboxIds } }),
          models.Notification.deleteMany({ recipientUserId: { $in: createdUserIds } }),
          models.AuditLog.deleteMany({ actorUserId: adminUserId }),
        ]);
      }
    } finally {
      await conn.close();
    }
  }, 30000);

  it('rejects unknown job types and deduplicates 10 parallel identical enqueues', async () => {
    expect(ALLOWED_JOB_TYPES).toContain('EXPIRE_INVENTORY_RESERVATION');
    await expect(
      jobs.enqueueJob({
        jobType: 'ARBITRARY_DANGEROUS_JOB' as never,
        payload: {},
        idempotencyKey: `${runId}-bad`,
      }),
    ).rejects.toThrow();

    const idemKey = `${runId}-dup-enqueue`;
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        jobs.enqueueJob({
          jobType: 'MONITOR_STORAGE_USAGE',
          payload: { runId, dryRun: true },
          idempotencyKey: idemKey,
          priority: 999,
        }),
      ),
    );
    const uniqueIds = new Set(results.map((r) => r.id));
    expect(uniqueIds.size).toBe(1);
    const persistedId = new Types.ObjectId(results[0].id);
    createdJobIds.push(persistedId);

    const count = await models.Job.countDocuments({ idempotencyKey: idemKey });
    expect(count).toBe(1);
  }, 30000);

  it('guarantees exclusive single-winner claiming across 5 competing workers', async () => {
    const target = await jobs.enqueueJob({
      jobType: 'EXPIRE_INVENTORY_RESERVATION',
      payload: { runId },
      idempotencyKey: `${runId}-claim-5w`,
      priority: 1,
      runAt: new Date('2020-01-01T00:00:00Z'),
    });
    createdJobIds.push(new Types.ObjectId(target.id));

    const workers = ['w-1', 'w-2', 'w-3', 'w-4', 'w-5'];
    const claims = await Promise.all(workers.map((w) => jobs.claimNextJob(w, 60)));
    const matchingClaims = claims.filter((c) => c?.id === target.id);
    expect(matchingClaims.length).toBe(1);

    // Complete all claimed jobs so queue stays clean
    for (const c of claims) {
      if (c) {
        const done = await jobs.completeJob(c.id, c.leaseToken);
        expect(done).toBe(true);
      }
    }
  }, 30000);

  it('recovers expired leases and fences stale workers on renew, complete, and fail', async () => {
    const job = await jobs.enqueueJob({
      jobType: 'CHECK_OVERDUE_SHIPMENT',
      payload: { runId },
      idempotencyKey: `${runId}-lease-fence`,
      priority: 1,
      runAt: new Date('2020-01-01T00:00:01Z'),
    });
    createdJobIds.push(new Types.ObjectId(job.id));

    // Worker A claims with an already-expired lease (-15s)
    const claimA = await jobs.claimNextJob('stale-worker-A', -15);
    expect(claimA?.id).toBe(job.id);

    // Worker B recovers the expired lease with a NEW fencing token
    const claimB = await jobs.claimNextJob('fresh-worker-B', 60);
    expect(claimB?.id).toBe(job.id);
    expect(claimB?.leaseToken).not.toBe(claimA?.leaseToken);

    // Stale Worker A MUST be fenced on renew, complete, AND fail
    expect(await jobs.renewLease(claimA!.id, claimA!.leaseToken, 60)).toBe(false);
    expect(await jobs.completeJob(claimA!.id, claimA!.leaseToken)).toBe(false);
    expect(await jobs.failJob(claimA!.id, claimA!.leaseToken, 'stale error', true)).toBeNull();

    // Valid Worker B can renew and complete
    expect(await jobs.renewLease(claimB!.id, claimB!.leaseToken, 60)).toBe(true);
    expect(await jobs.completeJob(claimB!.id, claimB!.leaseToken)).toBe(true);
  }, 30000);

  it('handles retry backoff, DEAD_LETTER transition, cancel guards, and audited admin retry', async () => {
    const job = await jobs.enqueueJob({
      jobType: 'RECONCILE_PAYMENT',
      payload: { runId },
      idempotencyKey: `${runId}-dlq`,
      priority: 1,
      maxAttempts: 2,
      runAt: new Date('2020-01-01T00:00:02Z'),
    });
    createdJobIds.push(new Types.ObjectId(job.id));

    // Attempt 1 fails retryably -> RETRY_SCHEDULED
    const c1 = await jobs.claimNextJob('dlq-w1', 60);
    expect(c1?.id).toBe(job.id);
    expect(await jobs.failJob(c1!.id, c1!.leaseToken, 'Transient timeout 1', true)).toBe('RETRY_SCHEDULED');

    // Pull runAt back to simulate backoff elapsed
    await models.Job.updateOne({ _id: new Types.ObjectId(job.id) }, { $set: { runAt: new Date(Date.now() - 1000) } });

    // Attempt 2 fails -> maxAttempts exhausted -> DEAD_LETTER
    const c2 = await jobs.claimNextJob('dlq-w2', 60);
    expect(c2?.id).toBe(job.id);
    expect(await jobs.failJob(c2!.id, c2!.leaseToken, 'Transient timeout 2', true)).toBe('DEAD_LETTER');

    // Cannot cancel a DEAD_LETTER job
    await expect(jobs.cancelJob(adminUserId.toString(), job.id)).rejects.toThrow();

    // Authorized admin retry resets to PENDING with attempts = 0 and creates audit record
    const retried = await jobs.retryDeadLetterJob(adminUserId.toString(), job.id);
    expect(retried.status).toBe('PENDING');
    expect(retried.attempts).toBe(0);

    const auditCount = await models.AuditLog.countDocuments({
      actorUserId: adminUserId,
      action: 'JOB_RETRY_REQUESTED',
      resourceId: job.id,
    });
    expect(auditCount).toBe(1);

    // Complete retried job cleanly
    const c3 = await jobs.claimNextJob('dlq-w3', 60);
    if (c3) await jobs.completeJob(c3.id, c3.leaseToken);
  }, 30000);

  it('processes outbox events into deduplicated jobs and enforces notification isolation & concurrent read safety', async () => {
    const outbox = await models.OutboxEvent.create({
      eventType: 'ORDER_CREATED',
      aggregateType: 'ORDER',
      aggregateId: new Types.ObjectId(),
      payload: { runId },
      status: 'PENDING',
      scheduledAt: new Date(Date.now() - 60_000),
    });
    createdOutboxIds.push(outbox._id as Types.ObjectId);

    const processed = await jobs.processNextOutboxEvent('f5-outbox-worker', 'PROCESS_NOTIFICATION');
    expect(processed?.status).toBe('PROCESSED');

    const expectedJobKey = `outbox:${processed!.id}:PROCESS_NOTIFICATION`;
    const createdJob = (await models.Job.findOne({ idempotencyKey: expectedJobKey }).lean()) as unknown as {
      _id: Types.ObjectId;
    } | null;
    expect(createdJob).toBeTruthy();
    if (createdJob) createdJobIds.push(createdJob._id);

    // Notification isolation & concurrent mark-as-read
    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    createdUserIds.push(userA, userB);

    const n1 = await models.Notification.create({
      recipientUserId: userA,
      notificationType: 'ORDER_CREATED',
      title: 'F5 Order A',
      message: 'Scoped to A only',
    });
    const n2 = await models.Notification.create({
      recipientUserId: userA,
      notificationType: 'LOW_STOCK',
      title: 'F5 Low Stock A',
      message: 'Scoped to A only',
    });
    await models.Notification.create({
      recipientUserId: userB,
      notificationType: 'ORDER_CREATED',
      title: 'F5 Order B',
      message: 'Scoped to B only',
    });

    // User B CANNOT mark User A's notification read
    await expect(jobs.markNotificationRead(userB.toString(), (n1._id as Types.ObjectId).toString())).rejects.toThrow();

    // 5 concurrent markNotificationRead calls on n1 -> idempotent
    await Promise.all(
      Array.from({ length: 5 }, () => jobs.markNotificationRead(userA.toString(), (n1._id as Types.ObjectId).toString())),
    );
    const listAAfter1 = await jobs.listUserNotifications(userA.toString());
    expect(listAAfter1.unreadCount).toBe(1); // n2 still unread

    // markAllNotificationsRead clears only A's remaining unread (n2), leaves B untouched
    const markAll = await jobs.markAllNotificationsRead(userA.toString());
    expect(markAll.updatedCount).toBe(1);
    expect((await jobs.listUserNotifications(userA.toString())).unreadCount).toBe(0);
    expect((await jobs.listUserNotifications(userB.toString())).unreadCount).toBe(1);
    expect(n2._id).toBeDefined();
  }, 30000);
});
