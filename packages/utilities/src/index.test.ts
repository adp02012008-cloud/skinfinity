import { describe, expect, it } from 'vitest';
import { cn, formatPaiseToInr, rupeesToPaise } from './index.js';

describe('utilities', () => {
  it('formats paise to INR currency string', () => {
    expect(formatPaiseToInr(100000)).toBe('₹1,000.00');
    expect(formatPaiseToInr(123456)).toBe('₹1,234.56');
    expect(formatPaiseToInr(0)).toBe('₹0.00');
  });

  it('converts rupees to integer paise safely', () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(1000)).toBe(100000);
  });

  it('joins truthy class names', () => {
    expect(cn('px-2', false, undefined, null, 'py-1')).toBe('px-2 py-1');
  });
});
