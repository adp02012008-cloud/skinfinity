import '../src/config/load-env';
import mongoose, { Types } from 'mongoose';
import { COLLECTIONS } from '../src/database/database.constants';
import { AuditLogSchema } from '../src/modules/audit/schemas/audit-log.schema';
import { JobsService } from '../src/modules/jobs/jobs.service';
import { JobSchema } from '../src/modules/jobs/schemas/job.schema';
import { OutboxEventSchema } from '../src/modules/jobs/schemas/outbox-event.schema';
import { NotificationSchema } from '../src/modules/notifications/schemas/notification.schema';

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri ? describe : describe.skip;

describeLive('Phase 14 Live MongoDB Jobs, Leases, Crash Recovery & Outbox', () => {
  const runId = Date.now().toString(36);
  let conn: mongoose.Connection;
  let jobs: JobsService;

  beforeAll(async () => {
    conn = await mongoose.createConnection(testUri!, {
      dbName: 'skinfinity_test',
      serverSelectionTimeoutMS: 5000,
    }).asPromise();

    const m = (name: string, schema: mongoose.Schema, collection: string): mongoose.Model<Record<string, unknown>> =>
      conn.model<Record<string, unknown>>(name, schema, collection);

    jobs = new JobsService(
      m('Job', JobSchema, COLLECTIONS.JOBS) as never,
      m('OutboxEvent', OutboxEventSchema, COLLECTIONS.OUTBOX_EVENTS) as never,
      m('Notification', NotificationSchema, COLLECTIONS.NOTIFICATIONS) as never,
      m('AuditLog', AuditLogSchema, COLLECTIONS.AUDIT_LOGS) as never,
    );
  }, 30_000);

  afterAll(async () => {
    if (conn) await conn.close();
  });

  it('guarantees only one worker claims a pending job concurrently', async () => {
    const uniqueKey = `p14-claim-${runId}`;
    await jobs.enqueueJob({
      jobType: 'EXPIRE_INVENTORY_RESERVATION',
      payload: { runId },
      idempotencyKey: uniqueKey,
      priority: 1,
    });

    // Duplicate enqueue returns existing job
    const dup = await jobs.enqueueJob({
      jobType: 'EXPIRE_INVENTORY_RESERVATION',
      payload: { runId },
      idempotencyKey: uniqueKey,
    });
    expect(dup.idempotencyKey).toBe(uniqueKey);

    const [a, b] = await Promise.all([
      jobs.claimNextJob('worker-A', 60),
      jobs.claimNextJob('worker-B', 60),
    ]);

    const claimed = [a, b].filter(Boolean);
    expect(claimed.length).toBeGreaterThanOrEqual(1);
    if (a && b) {
      expect(a.id).not.toBe(b.id);
    }

    // Complete claimed job(s) so queue stays clean
    for (const c of claimed) {
      if (c) await jobs.completeJob(c.id, c.leaseToken);
    }
  }, 30_000);

  it('recovers expired leases and rejects stale worker completions', async () => {
    const key = `p14-lease-${runId}`;
    const created = await jobs.enqueueJob({
      jobType: 'CHECK_OVERDUE_SHIPMENT',
      payload: { runId },
      idempotencyKey: key,
      priority: 1,
    });

    // Worker A claims with an already-expired lease (-10s)
    const claimA = await jobs.claimNextJob('worker-A', -10);
    expect(claimA).not.toBeNull();
    expect(claimA?.id).toBe(created.id);

    // Worker B recovers the expired lease
    const claimB = await jobs.claimNextJob('worker-B', 60);
    expect(claimB).not.toBeNull();
    expect(claimB?.id).toBe(created.id);
    expect(claimB?.leaseToken).not.toBe(claimA?.leaseToken);

    // Stale Worker A tries to complete -> MUST be rejected!
    const staleComplete = await jobs.completeJob(claimA!.id, claimA!.leaseToken);
    expect(staleComplete).toBe(false);

    // Current Worker B completes -> MUST succeed!
    const validComplete = await jobs.completeJob(claimB!.id, claimB!.leaseToken);
    expect(validComplete).toBe(true);
  }, 30_000);

  it('moves exhausted jobs to DEAD_LETTER and allows controlled admin retry', async () => {
    const created = await jobs.enqueueJob({
      jobType: 'RECONCILE_PAYMENT',
      payload: { runId },
      idempotencyKey: `p14-dlq-${runId}`,
      priority: 1,
      maxAttempts: 1,
    });

    const claimed = await jobs.claimNextJob('worker-C', 60);
    expect(claimed?.id).toBe(created.id);

    const status = await jobs.failJob(claimed!.id, claimed!.leaseToken, 'Provider timeout', true);
    expect(status).toBe('DEAD_LETTER');

    const retried = await jobs.retryDeadLetterJob(new Types.ObjectId().toString(), created.id);
    expect(retried.status).toBe('PENDING');

    const reClaimed = await jobs.claimNextJob('worker-D', 60);
    if (reClaimed) await jobs.completeJob(reClaimed.id, reClaimed.leaseToken);
  }, 30_000);

  it('processes outbox events into deduplicated jobs and scopes notifications', async () => {
    const Outbox = conn.model('OutboxEvent');
    const Notification = conn.model('Notification');

    await Outbox.create({
      eventType: 'ORDER_CREATED',
      aggregateType: 'ORDER',
      aggregateId: new Types.ObjectId(),
      payload: { runId },
      status: 'PENDING',
      scheduledAt: new Date(Date.now() - 1000),
    });

    const processed = await jobs.processNextOutboxEvent('outbox-worker-1', 'PROCESS_NOTIFICATION');
    expect(processed?.status).toBe('PROCESSED');

    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    const note = await Notification.create({
      recipientUserId: userA,
      notificationType: 'SYSTEM_TEST',
      title: 'Test Alert',
      message: 'Scoped to user A only',
    });

    const listA = await jobs.listUserNotifications(userA.toString());
    const listB = await jobs.listUserNotifications(userB.toString());
    expect(listA.unreadCount).toBe(1);
    expect(listB.unreadCount).toBe(0);

    await jobs.markNotificationRead(userA.toString(), (note._id as Types.ObjectId).toString());
    const afterRead = await jobs.listUserNotifications(userA.toString());
    expect(afterRead.unreadCount).toBe(0);
  }, 30_000);
});
