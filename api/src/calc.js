import Decimal from 'decimal.js';

function daysInMonth(year, month1Based) {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function calculateTenureYears(tenureYears = 0, tenureMonths = 0) {
  const totalMonths = new Decimal(tenureYears).mul(12).plus(tenureMonths);
  return totalMonths.div(12);
}

export function calculateMaturityDate(bookingDate, tenureYears = 0, tenureMonths = 0) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bookingDate);
  if (!match) {
    throw new Error('Invalid bookingDate format; expected YYYY-MM-DD');
  }

  const startYear = Number(match[1]);
  const startMonth = Number(match[2]);
  const startDay = Number(match[3]);

  const totalMonthsToAdd = tenureYears * 12 + tenureMonths;
  const zeroBasedMonth = startMonth - 1 + totalMonthsToAdd;
  const targetYear = startYear + Math.floor(zeroBasedMonth / 12);
  const targetMonth = (zeroBasedMonth % 12) + 1;

  const clampedDay = Math.min(startDay, daysInMonth(targetYear, targetMonth));

  const y = String(targetYear).padStart(4, '0');
  const m = String(targetMonth).padStart(2, '0');
  const d = String(clampedDay).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateFd({
  amount,
  interestRate,
  tenureYears = 0,
  tenureMonths = 0,
  interestType,
  bookingDate,
}) {
  const P = new Decimal(amount);
  const r = new Decimal(interestRate);
  const t = calculateTenureYears(tenureYears, tenureMonths);

  let maturity;
  let interest;

  if (interestType === 'Cumulative') {
    const rateFactor = new Decimal(1).plus(r.div(400));
    const periods = t.mul(4);
    maturity = P.mul(rateFactor.pow(periods));
    interest = maturity.minus(P);
  } else if (interestType === 'Non-cumulative') {
    interest = P.mul(r).div(100).mul(t);
    maturity = P;
  } else {
    throw new Error('Invalid interestType; expected Cumulative or Non-cumulative');
  }

  const expectedInterest = interest.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  const maturityValue = maturity.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  const maturityDate = calculateMaturityDate(bookingDate, tenureYears, tenureMonths);

  return {
    maturityDate,
    expectedInterest,
    maturityValue,
  };
}

export function formatWholeRupees(value) {
  return new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString();
}
