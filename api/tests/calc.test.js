import { describe, it, expect } from 'vitest';
import { calculateFd, calculateMaturityDate, formatWholeRupees } from '../src/calc.js';

describe('FD calculations (Shah family samples)', () => {
  it('calculates FD-1 (Individual, Cumulative): 74,441 / 5,74,441 / 2028-04-01', () => {
    const res = calculateFd({
      amount: '500000',
      interestRate: '7.00',
      tenureYears: 2,
      tenureMonths: 0,
      interestType: 'Cumulative',
      bookingDate: '2026-04-01',
    });

    expect(res.maturityDate).toBe('2028-04-01');
    expect(formatWholeRupees(res.expectedInterest)).toBe('74441');
    expect(formatWholeRupees(res.maturityValue)).toBe('574441');
  });

  it('calculates FD-2 (Joint, Non-cumulative): 72,500 / 10,00,000 / 2027-07-15', () => {
    const res = calculateFd({
      amount: '1000000',
      interestRate: '7.25',
      tenureYears: 1,
      tenureMonths: 0,
      interestType: 'Non-cumulative',
      bookingDate: '2026-07-15',
    });

    expect(res.maturityDate).toBe('2027-07-15');
    expect(formatWholeRupees(res.expectedInterest)).toBe('72500');
    expect(formatWholeRupees(res.maturityValue)).toBe('1000000');
  });

  it('calculates FD-3 (Company, Cumulative): 2,78,348 / 27,78,348 / 2027-12-01', () => {
    const res = calculateFd({
      amount: '2500000',
      interestRate: '7.10',
      tenureYears: 1,
      tenureMonths: 6,
      interestType: 'Cumulative',
      bookingDate: '2026-06-01',
    });

    expect(res.maturityDate).toBe('2027-12-01');
    expect(formatWholeRupees(res.expectedInterest)).toBe('278348');
    expect(formatWholeRupees(res.maturityValue)).toBe('2778348');
  });
});

describe('calculateMaturityDate month-end clamping', () => {
  it('clamps Jan 31 + 1 month to Feb 28 on non-leap year', () => {
    expect(calculateMaturityDate('2026-01-31', 0, 1)).toBe('2026-02-28');
  });

  it('clamps Jan 31 + 1 month to Feb 29 on leap year', () => {
    expect(calculateMaturityDate('2028-01-31', 0, 1)).toBe('2028-02-29');
  });

  it('clamps Feb 29 leap day + 1 year to Feb 28 non-leap year', () => {
    expect(calculateMaturityDate('2024-02-29', 1, 0)).toBe('2025-02-28');
  });

  it('clamps Aug 31 + 1 month to Sep 30', () => {
    expect(calculateMaturityDate('2026-08-31', 0, 1)).toBe('2026-09-30');
  });
});
