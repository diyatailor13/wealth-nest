import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { FixedDeposit, FamilyMember, Company } from '../src/models/index.js';
import { AUTH_COOKIE_NAME, signAuthToken } from '../src/middleware/auth.js';
import { calculateFd, formatWholeRupees } from '../src/calc.js';
import { getTodayIST } from '../src/dates.js';

const d128 = (v) => mongoose.Types.Decimal128.fromString(String(v));

function makeCookie(userId) {
  const token = signAuthToken({ _id: userId, name: 'Vikram Shah', email: 'vikram@example.com' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Dashboard API (/api/dashboard)', () => {
  let familyId;
  let cookie;

  beforeEach(() => {
    vi.restoreAllMocks();
    config.jwtSecret = 'test-secret-for-vitest-only-at-least-32-chars';
    familyId = new mongoose.Types.ObjectId();
    cookie = makeCookie(familyId);
  });

  it('returns Shah family totals counting each Active FD once and excludes Matured/Closed', async () => {
    const vikramId = new mongoose.Types.ObjectId();
    const bhaktiId = new mongoose.Types.ObjectId();
    const mananId = new mongoose.Types.ObjectId();
    const vivaanId = new mongoose.Types.ObjectId();
    const veradataId = new mongoose.Types.ObjectId();

    const members = [
      { _id: vikramId, familyId, name: 'Vikram Shah' },
      { _id: bhaktiId, familyId, name: 'Bhakti Shah' },
      { _id: mananId, familyId, name: 'Manan Shah' },
      { _id: vivaanId, familyId, name: 'Vivaan Shah' },
    ];
    const companies = [{ _id: veradataId, familyId, name: 'Veradata Technologies (OPC) Pvt Ltd' }];

    const c1 = calculateFd({
      amount: '500000',
      interestRate: '7.00',
      tenureYears: 2,
      tenureMonths: 0,
      interestType: 'Cumulative',
      bookingDate: '2026-04-01',
    });
    const c2 = calculateFd({
      amount: '1000000',
      interestRate: '7.25',
      tenureYears: 1,
      tenureMonths: 0,
      interestType: 'Non-cumulative',
      bookingDate: '2026-07-15',
    });
    const c3 = calculateFd({
      amount: '2500000',
      interestRate: '7.10',
      tenureYears: 1,
      tenureMonths: 6,
      interestType: 'Cumulative',
      bookingDate: '2026-06-01',
    });

    const fds = [
      {
        _id: new mongoose.Types.ObjectId(),
        familyId,
        seqNo: 1,
        ownershipType: 'Individual',
        holders: [{ memberId: bhaktiId, order: 1 }],
        bank: 'SBI',
        amount: d128('500000.00'),
        expectedInterest: d128(c1.expectedInterest),
        maturityValue: d128(c1.maturityValue),
        maturityDate: c1.maturityDate,
        status: 'Active',
        nominee: { name: 'Manan Shah', relationship: 'Son' },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId,
        seqNo: 2,
        ownershipType: 'Joint',
        holders: [
          { memberId: vikramId, order: 1 },
          { memberId: bhaktiId, order: 2 },
        ],
        bank: 'HDFC Bank',
        amount: d128('1000000.00'),
        expectedInterest: d128(c2.expectedInterest),
        maturityValue: d128(c2.maturityValue),
        maturityDate: c2.maturityDate,
        status: 'Active',
        nominee: { name: 'Vivaan Shah', relationship: 'Son' },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId,
        seqNo: 3,
        ownershipType: 'Company',
        companyId: veradataId,
        holders: [],
        bank: 'ICICI Bank',
        amount: d128('2500000.00'),
        expectedInterest: d128(c3.expectedInterest),
        maturityValue: d128(c3.maturityValue),
        maturityDate: c3.maturityDate,
        status: 'Active',
      },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId,
        seqNo: 4,
        ownershipType: 'Individual',
        holders: [{ memberId: vikramId, order: 1 }],
        bank: 'Axis Bank',
        amount: d128('999999.00'),
        expectedInterest: d128('50000.00'),
        maturityValue: d128('1049999.00'),
        maturityDate: '2026-01-01',
        status: 'Closed',
      },
    ];

    vi.spyOn(FixedDeposit, 'find').mockImplementation((query) => {
      const list = fds
        .filter((f) => String(f.familyId) === String(query.familyId) && f.status === query.status)
        .sort((a, b) => a.maturityDate.localeCompare(b.maturityDate));
      return { sort: () => ({ lean: async () => list }), lean: async () => list };
    });
    vi.spyOn(FamilyMember, 'find').mockReturnValue({
      sort: () => ({ lean: async () => members }),
    });
    vi.spyOn(Company, 'find').mockReturnValue({
      sort: () => ({ lean: async () => companies }),
    });

    const res = await request(app).get('/api/dashboard').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.activeCount).toBe(3);
    expect(formatWholeRupees(res.body.totalPrincipal)).toBe('4000000');
    expect(formatWholeRupees(res.body.expectedInterest)).toBe('425289');
    expect(formatWholeRupees(res.body.maturityValue)).toBe('4352789');

    const byType = Object.fromEntries(res.body.byOwnership.map((o) => [o.type, o]));
    expect(formatWholeRupees(byType.Company.amount)).toBe('2500000');
    expect(byType.Company.percent).toBe(62.5);
    expect(formatWholeRupees(byType.Joint.amount)).toBe('1000000');
    expect(byType.Joint.percent).toBe(25);
    expect(formatWholeRupees(byType.Individual.amount)).toBe('500000');
    expect(byType.Individual.percent).toBe(12.5);

    expect(res.body.byHolder.map((h) => [h.name, formatWholeRupees(h.amount)])).toEqual([
      ['Veradata Technologies (OPC) Pvt Ltd', '2500000'],
      ['Vikram Shah', '1000000'],
      ['Bhakti Shah', '500000'],
      ['Manan Shah', '0'],
      ['Vivaan Shah', '0'],
    ]);

    expect(res.body.upcomingMaturities.map((u) => u.label)).toEqual(['FD-2', 'FD-3', 'FD-1']);
    expect(res.body.asOfDate).toBe(getTodayIST());
    expect(res.body.maturingInNext30Days).toBe(0);
  });
});
