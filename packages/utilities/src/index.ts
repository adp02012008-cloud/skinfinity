const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/**
 * Formats an integer amount in paise (e.g. 100050 -> "₹1,000.50").
 */
export function formatPaiseToInr(amountInPaise: number): string {
  if (!Number.isFinite(amountInPaise)) {
    throw new Error('Amount in paise must be a finite number');
  }
  return inrFormatter.format(amountInPaise / 100);
}

/**
 * Converts a rupee amount to integer paise safely using rounding.
 */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error('Amount in rupees must be a finite number');
  }
  return Math.round(rupees * 100);
}

/**
 * Formats a Date or ISO date string in Indian display format (e.g. "26 Dec 2026").
 */
export function formatDateIn(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date provided to formatDateIn');
  }
  return dateFormatter.format(date);
}

/**
 * Joins truthy CSS class names cleanly.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
