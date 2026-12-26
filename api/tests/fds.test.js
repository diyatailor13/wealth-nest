import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { FixedDeposit, FamilyMember, Company, Counter } from '../src/models/index.js';
import { AUTH_COOKIE_NAME, signAuthToken } from '../src/middleware/auth.js';

function makeCookie(userId) {
  const token = signAuthToken({ _id: userId, name: 'Vikram Shah', email: 'vikram@example.com' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('FD API (/api/fds)', () => {
  let familyId;
  let otherFamilyId;
  let cookie;
  let members;
  let companies;
  let fds;
  let seq;

  beforeEach(() => {
    vi.restoreAllMocks();
    config.jwtSecret = 'test-secret-for-vitest-only-at-least-32-chars';
    familyId = new mongoose.Types.ObjectId();
    otherFamilyId = new mongoose.Types.ObjectId();
    cookie = makeCookie(familyId);
    seq = 0;

    members = [
      { _id: new mongoose.Types.ObjectId(), familyId, name: 'Vikram Shah', status: 'Active' },
      { _id: new mongoose.Types.ObjectId(), familyId, name: 'Bhakti Shah', status: 'Active' },
      { _id: new mongoose.Types.ObjectId(), familyId, name: 'Old Member', status: 'Inactive' },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId: otherFamilyId,
        name: 'Stranger',
        status: 'Active',
      },
    ];
    companies = [
      {
        _id: new mongoose.Types.ObjectId(),
        familyId,
        name: 'Veradata Technologies (OPC) Pvt Ltd',
        status: 'Active',
        members: [{ memberId: members[0]._id, role: 'Director' }],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId: otherFamilyId,
        name: 'Other Co',
        status: 'Active',
        members: [],
      },
    ];
    fds = [];

    vi.spyOn(FamilyMember, 'find').mockImplementation((query) => {
      const list = members.filter((m) => {
        if (String(m.familyId) !== String(query.familyId)) return false;
        if (query._id?.$in) {
          return query._id.$in.some((id) => String(id) === String(m._id));
        }
        return true;
      });
      return { lean: async () => list };
    });

    vi.spyOn(Company, 'find').mockImplementation((query) => {
      const list = companies.filter((c) => String(c.familyId) === String(query.familyId));
      return { lean: async () => list };
    });

    vi.spyOn(Company, 'findOne').mockImplementation((query) => {
      const found =
        companies.find(
          (c) =>
            String(c._id) === String(query._id) && String(c.familyId) === String(query.familyId)
        ) || null;
      return { lean: async () => found };
    });

    vi.spyOn(Counter, 'findOneAndUpdate').mockImplementation(async () => {
      seq += 1;
      return { familyId, seq };
    });

    vi.spyOn(FixedDeposit, 'findOne').mockImplementation((query) => {
      const found =
        fds.find((fd) => {
          if (query.familyId && String(fd.familyId) !== String(query.familyId)) return false;
          if (query.bank && fd.bank !== query.bank) return false;
          if (query.fdNumber && fd.fdNumber !== query.fdNumber) return false;
          if (query._id) {
            if (typeof query._id === 'object' && query._id.$ne) {
              if (String(fd._id) === String(query._id.$ne)) return false;
            } else if (String(fd._id) !== String(query._id)) {
              return false;
            }
          }
          return true;
        }) || null;
      return {
        lean: async () => (found ? { ...found } : null),
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    });

    vi.spyOn(FixedDeposit, 'find').mockImplementation((query) => {
      const list = fds.filter((fd) => {
        if (String(fd.familyId) !== String(query.familyId)) return false;
        if (query['holders.memberId']) {
          if (!fd.holders.some((h) => String(h.memberId) === String(query['holders.memberId']))) {
            return false;
          }
        }
        if (query.companyId && String(fd.companyId) !== String(query.companyId)) return false;
        if (query.bank && fd.bank !== query.bank) return false;
        if (query.ownershipType && fd.ownershipType !== query.ownershipType) return false;
        if (query.status && fd.status !== query.status) return false;
        return true;
      });
      return {
        sort: () => ({
          lean: async () => [...list].sort((a, b) => a.maturityDate.localeCompare(b.maturityDate)),
        }),
        select: () => ({ lean: async () => list.map((f) => ({ bank: f.bank })) }),
        lean: async () => list,
      };
    });

    vi.spyOn(FixedDeposit, 'create').mockImplementation(async (doc) => {
      const rec = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        save: async function () {
          return this;
        },
      };
      fds.push(rec);
      return rec;
    });
  });

  it('calculates preview without saving anything', async () => {
    const res = await request(app).post('/api/fds/calculate').set('Cookie', cookie).send({
      amount: '5,00,000',
      interestRate: '7.00',
      tenureYears: 2,
      tenureMonths: 0,
      interestType: 'Cumulative',
      bookingDate: '2026-04-01',
    });

    expect(res.status).toBe(200);
    expect(res.body.maturityDate).toBe('2028-04-01');
    expect(res.body.expectedInterest).toBe('74440.89');
    expect(fds.length).toBe(0);
  });

  it('saves Individual, Joint, and Company FDs and matches memberId for Joint holder 2+', async () => {
    const fd1 = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[1]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-1001',
        amount: '500000',
        bookingDate: '2026-04-01',
        tenureYears: 2,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
        nominee: { name: 'Manan Shah', relationship: 'Son' },
      });
    expect(fd1.status).toBe(201);
    expect(fd1.body.fd.label).toBe('FD-1');
    expect(fd1.body.fd.maturityDate).toBe('2028-04-01');

    const fd2 = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Joint',
        holders: [{ memberId: String(members[0]._id) }, { memberId: String(members[1]._id) }],
        bank: 'HDFC Bank',
        fdNumber: 'HDFC-2001',
        amount: '1000000',
        bookingDate: '2026-07-15',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.25',
        interestType: 'Non-cumulative',
      });
    expect(fd2.status).toBe(201);
    expect(fd2.body.fd.label).toBe('FD-2');

    const fd3 = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Company',
        companyId: String(companies[0]._id),
        bank: 'ICICI Bank',
        fdNumber: 'ICICI-3001',
        amount: '2500000',
        bookingDate: '2026-06-01',
        tenureYears: 1,
        tenureMonths: 6,
        interestRate: '7.10',
        interestType: 'Cumulative',
      });
    expect(fd3.status).toBe(201);
    expect(fd3.body.fd.label).toBe('FD-3');

    const bhaktiList = await request(app)
      .get(`/api/fds?memberId=${members[1]._id}&status=Active`)
      .set('Cookie', cookie);
    expect(bhaktiList.status).toBe(200);
    expect(bhaktiList.body.fds.map((f) => f.label).sort()).toEqual(['FD-1', 'FD-2']);
  });

  it('rejects Joint with 1 holder, Inactive member, cross-family IDs, duplicate FD number, and future date', async () => {
    const jointOne = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Joint',
        holders: [{ memberId: String(members[0]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-1',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(jointOne.status).toBe(400);
    expect(jointOne.body.error.fields.holders).toBeTruthy();

    const inactive = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[2]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-2',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.fields.holders).toMatch(/Active/);

    const crossMember = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[3]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-3',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(crossMember.status).toBe(400);
    expect(crossMember.body.error.fields.holders).toMatch(/belong to your family/);

    const crossCompany = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Company',
        companyId: String(companies[1]._id),
        bank: 'SBI',
        fdNumber: 'SBI-4',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(crossCompany.status).toBe(400);
    expect(crossCompany.body.error.fields.companyId).toMatch(/belong to your family/);

    const futureDate = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[0]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-5',
        amount: '100000',
        bookingDate: '2099-01-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(futureDate.status).toBe(400);
    expect(futureDate.body.error.fields.bookingDate).toBeTruthy();

    await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[0]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-DUP',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    const dup = await request(app)
      .post('/api/fds')
      .set('Cookie', cookie)
      .send({
        ownershipType: 'Individual',
        holders: [{ memberId: String(members[0]._id) }],
        bank: 'SBI',
        fdNumber: 'SBI-DUP',
        amount: '100000',
        bookingDate: '2026-04-01',
        tenureYears: 1,
        tenureMonths: 0,
        interestRate: '7.00',
        interestType: 'Cumulative',
      });
    expect(dup.status).toBe(409);
  });
});
