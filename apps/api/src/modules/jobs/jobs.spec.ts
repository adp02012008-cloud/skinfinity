import {
  calculateRetryDelayMs,
  generateLeaseToken,
  generateTimeSlotKey,
  isAllowedJobType,
} from './job-rules';

describe('Jobs & Worker Rules (Phase 14)', () => {
  it('accepts only allowlisted job types', () => {
    expect(isAllowedJobType('EXPIRE_INVENTORY_RESERVATION')).toBe(true);
    expect(isAllowedJobType('RECONCILE_PAYMENT')).toBe(true);
    expect(isAllowedJobType('RUN_SHELL_COMMAND')).toBe(false);
  });

  it('computes exponential backoff with bounded jitter and max cap', () => {
    expect(calculateRetryDelayMs({ attempt: 1, baseDelayMs: 10_000, maxDelayMs: 300_000, randomFn: () => 0.5 })).toBe(10_000);
    expect(calculateRetryDelayMs({ attempt: 2, baseDelayMs: 10_000, maxDelayMs: 300_000, randomFn: () => 0.5 })).toBe(20_000);
    expect(calculateRetryDelayMs({ attempt: 3, baseDelayMs: 10_000, maxDelayMs: 300_000, randomFn: () => 0.5 })).toBe(40_000);
    expect(calculateRetryDelayMs({ attempt: 20, baseDelayMs: 10_000, maxDelayMs: 300_000, randomFn: () => 1 })).toBe(300_000);
  });

  it('generates unique lease fencing tokens and deterministic time-slot keys', () => {
    const t1 = generateLeaseToken();
    const t2 = generateLeaseToken();
    expect(t1).not.toBe(t2);

    const ts = new Date('2026-12-26T12:00:10.000Z');
    const tsSameSlot = new Date('2026-12-26T12:00:50.000Z');
    expect(generateTimeSlotKey('EXPIRE_INVENTORY_RESERVATION', 1, ts)).toBe(
      generateTimeSlotKey('EXPIRE_INVENTORY_RESERVATION', 1, tsSameSlot),
    );
  });
});
