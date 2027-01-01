import { ReferenceNumberService, formatBusinessReference } from './reference-number.service';

describe('ReferenceNumberService (Batch C)', () => {
  it('formats readable references with 6-digit minimum padding', () => {
    expect(formatBusinessReference('PRD', 1)).toBe('PRD-000001');
    expect(formatBusinessReference('SEL', 42)).toBe('SEL-000042');
    expect(formatBusinessReference('ORD', 999999)).toBe('ORD-999999');
  });

  it('grows cleanly beyond 999,999 without truncation or collision', () => {
    expect(formatBusinessReference('PRD', 1_000_000)).toBe('PRD-1000000');
    expect(formatBusinessReference('SHP', 12_345_678)).toBe('SHP-12345678');
  });

  it('rejects invalid prefixes and non-positive sequences', () => {
    expect(() => formatBusinessReference('BAD' as never, 1)).toThrow();
    expect(() => formatBusinessReference('ORD', 0)).toThrow();
    expect(() => formatBusinessReference('ORD', -5)).toThrow();
    expect(() => formatBusinessReference('ORD', 1.5)).toThrow();
  });

  it('generates distinct sequential references under concurrent calls', async () => {
    const svc = new ReferenceNumberService();
    const counters = new Map<string, number>();
    svc.nextSequence = async (prefix) => {
      const next = (counters.get(prefix) ?? 0) + 1;
      counters.set(prefix, next);
      return next;
    };

    const results = await Promise.all([
      svc.generate('PRD'),
      svc.generate('PRD'),
      svc.generate('ORD'),
      svc.generate('PRD'),
    ]);
    expect(results).toEqual(['PRD-000001', 'PRD-000002', 'ORD-000001', 'PRD-000003']);
    expect(new Set(results).size).toBe(4);
  });
});
