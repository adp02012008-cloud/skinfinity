export const MAX_SAFE_PAISE = Number.MAX_SAFE_INTEGER;
export const BASIS_POINTS_DENOMINATOR = 10_000;

export function assertNonNegativeIntegerPaise(value: number, fieldName = 'amount'): number {
  if (!Number.isInteger(value) || value < 0 || !Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} must be a non-negative safe integer in paise`);
  }
  return value;
}

export function assertPositiveIntegerPaise(value: number, fieldName = 'amount'): number {
  if (!Number.isInteger(value) || value <= 0 || !Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} must be a positive safe integer in paise`);
  }
  return value;
}

/**
 * Computes percentage commission using integer basis points (1000 bps = 10%).
 * Uses standard half-up rounding to integer paise.
 */
export function calculateBasisPointsAmount(amountInPaise: number, basisPoints: number): number {
  assertNonNegativeIntegerPaise(amountInPaise, 'amountInPaise');
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > BASIS_POINTS_DENOMINATOR) {
    throw new Error('basisPoints must be an integer between 0 and 10000');
  }
  return Math.floor((amountInPaise * basisPoints + BASIS_POINTS_DENOMINATOR / 2) / BASIS_POINTS_DENOMINATOR);
}

export interface LedgerEntryDraft {
  direction: 'DEBIT' | 'CREDIT';
  amountPaise: number;
  currency: string;
}

/**
 * Verifies a double-entry ledger transaction balances per currency.
 */
export function assertBalancedLedgerEntries(entries: LedgerEntryDraft[]): void {
  if (entries.length < 2) {
    throw new Error('Ledger transaction must contain at least 2 entries');
  }

  const totalsByCurrency = new Map<string, { debit: number; credit: number }>();

  for (const entry of entries) {
    assertPositiveIntegerPaise(entry.amountPaise, 'amountPaise');
    const currency = entry.currency.toUpperCase();
    const current = totalsByCurrency.get(currency) ?? { debit: 0, credit: 0 };
    if (entry.direction === 'DEBIT') {
      current.debit += entry.amountPaise;
    } else {
      current.credit += entry.amountPaise;
    }
    totalsByCurrency.set(currency, current);
  }

  for (const [currency, totals] of totalsByCurrency.entries()) {
    if (totals.debit !== totals.credit) {
      throw new Error(
        `Unbalanced ledger transaction for ${currency}: debits (${totals.debit}) !== credits (${totals.credit})`,
      );
    }
  }
}
