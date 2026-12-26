import { randomBytes } from 'node:crypto';

export const ALLOWED_JOB_TYPES = [
  'EXPIRE_INVENTORY_RESERVATION',
  'EXPIRE_CHECKOUT_SESSION',
  'RECONCILE_PAYMENT',
  'RECONCILE_REFUND',
  'EVALUATE_SETTLEMENT_ELIGIBILITY',
  'CHECK_OVERDUE_SHIPMENT',
  'CHECK_RETURN_DEADLINES',
  'PROCESS_NOTIFICATION',
  'MONITOR_STORAGE_USAGE',
  'CHECK_FINANCIAL_CONSISTENCY',
] as const;

export type AllowedJobType = (typeof ALLOWED_JOB_TYPES)[number];

export function isAllowedJobType(jobType: string): jobType is AllowedJobType {
  return (ALLOWED_JOB_TYPES as readonly string[]).includes(jobType);
}

export function generateLeaseToken(): string {
  return `lease_${Date.now().toString(36)}_${randomBytes(6).toString('hex')}`;
}

export function generateWorkerId(prefix = 'worker'): string {
  return `${prefix}-${process.pid}-${randomBytes(3).toString('hex')}`;
}

/**
 * Computes exponential backoff with bounded jitter (±jitterRatio).
 */
export function calculateRetryDelayMs(params: {
  attempt: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  randomFn?: () => number;
}): number {
  const base = params.baseDelayMs ?? 10_000;
  const max = params.maxDelayMs ?? 300_000;
  const rand = params.randomFn ?? Math.random;
  const exp = Math.max(0, params.attempt - 1);
  const raw = Math.min(max, base * Math.pow(2, exp));
  const jitter = 0.8 + rand() * 0.4; // ±20%
  return Math.min(max, Math.round(raw * jitter));
}

/**
 * Deterministic recurring time-slot deduplication key so two schedulers never
 * create duplicate jobs for the same execution window.
 */
export function generateTimeSlotKey(jobType: AllowedJobType, slotMinutes: number, at: Date = new Date()): string {
  const slotMs = Math.max(1, slotMinutes) * 60_000;
  const bucket = Math.floor(at.getTime() / slotMs);
  return `sched:${jobType}:${bucket}`;
}
