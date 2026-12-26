import { redactMongoUri } from './database.config';
import {
  assertBalancedLedgerEntries,
  assertNonNegativeIntegerPaise,
  calculateBasisPointsAmount,
} from './utils/money.util';
import { assertNoMongoOperators, isValidObjectId } from './utils/query-safety.util';
import { evaluateStorageThreshold } from '../modules/storage/storage-provider.interface';

describe('Database utility foundations', () => {
  it('redacts credentials from MongoDB URI', () => {
    const redacted = redactMongoUri('mongodb+srv://alice:supersecret@cluster0.mongodb.net/skinfinity_dev');
    expect(redacted).not.toContain('alice');
    expect(redacted).not.toContain('supersecret');
    expect(redacted).toContain('***:***');
  });

  it('validates integer paise and calculates basis-point commission accurately', () => {
    expect(assertNonNegativeIntegerPaise(100000)).toBe(100000);
    expect(() => assertNonNegativeIntegerPaise(-1)).toThrow();
    expect(() => assertNonNegativeIntegerPaise(10.5)).toThrow();
    // 10% (1000 bps) of ₹1,000 (100000 paise) = ₹100 (10000 paise)
    expect(calculateBasisPointsAmount(100000, 1000)).toBe(10000);
  });

  it('enforces balanced double-entry ledger transactions', () => {
    expect(() =>
      assertBalancedLedgerEntries([
        { direction: 'DEBIT', amountPaise: 100000, currency: 'INR' },
        { direction: 'CREDIT', amountPaise: 90000, currency: 'INR' },
        { direction: 'CREDIT', amountPaise: 10000, currency: 'INR' },
      ]),
    ).not.toThrow();

    expect(() =>
      assertBalancedLedgerEntries([
        { direction: 'DEBIT', amountPaise: 100000, currency: 'INR' },
        { direction: 'CREDIT', amountPaise: 90000, currency: 'INR' },
      ]),
    ).toThrow(/Unbalanced ledger/);
  });

  it('prevents MongoDB operator injection and validates ObjectIds', () => {
    expect(isValidObjectId('507f1f77bcf86cd799439011')).toBe(true);
    expect(isValidObjectId('not-an-id')).toBe(false);
    expect(() => assertNoMongoOperators({ email: 'a@b.com' })).not.toThrow();
    expect(() => assertNoMongoOperators({ email: { $ne: null } })).toThrow();
    expect(() => assertNoMongoOperators({ 'roles.0': 'SUPER_ADMIN' })).toThrow();
  });

  it('evaluates configurable MongoDB storage warning thresholds', () => {
    expect(evaluateStorageThreshold(50, 100).level).toBe('OK');
    expect(evaluateStorageThreshold(65, 100).level).toBe('INFO');
    expect(evaluateStorageThreshold(82, 100).level).toBe('HIGH');
    expect(evaluateStorageThreshold(95, 100).level).toBe('CRITICAL');
  });
});
