import { describe, expect, it } from 'vitest';
import { formatDate, formatINR } from '@/lib/format';

describe('format helpers', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(formatINR('118000.00')).toBe('₹1,18,000.00');
    expect(formatINR(0)).toBe('₹0.00');
  });

  it('formats ISO dates as "12 Dec 2026"', () => {
    expect(formatDate('2026-12-12')).toBe('12 Dec 2026');
  });

  it('returns a dash for invalid values', () => {
    expect(formatINR('abc')).toBe('—');
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });
});
