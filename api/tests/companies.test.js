import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { Company, FamilyMember, FixedDeposit } from '../src/models/index.js';
import { AUTH_COOKIE_NAME, signAuthToken } from '../src/middleware/auth.js';

const d128 = (v) => mongoose.Types.Decimal128.fromString(String(v));

function makeCookie(userId) {
  const token = signAuthToken({ _id: userId, name: 'Vikram Shah', email: 'vikram@example.com' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Companies API (/api/companies)', () => {
  let familyId;
  let otherFamilyId;
  let cookie;
  let members;
  let companies;
  let fds;

  beforeEach(() => {
    vi.restoreAllMocks();
    config.jwtSecret = 'test-secret-for-vitest-only-at-least-32-chars';
    familyId = new mongoose.Types.ObjectId();
    otherFamilyId = new mongoose.Types.ObjectId();
    cookie = makeCookie(familyId);
    members = [
      { _id: new mongoose.Types.ObjectId(), familyId, name: 'Vikram Shah', status: 'Active' },
      {
        _id: new mongoose.Types.ObjectId(),
        familyId: otherFamilyId,
        name: 'Other',
        status: 'Active',
      },
    ];
    companies = [];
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
      return {
        sort: () => ({ lean: async () => list.map((c) => ({ ...c })) }),
        lean: async () => list.map((c) => ({ ...c })),
      };
    });

    vi.spyOn(Company, 'findOne').mockImplementation((query) => {
      const found =
        companies.find((c) => {
          if (query.familyId && String(c.familyId) !== String(query.familyId)) return false;
          if (query.name && c.name !== query.name) return false;
          if (query._id) {
            if (typeof query._id === 'object' && query._id.$ne) {
              if (String(c._id) === String(query._id.$ne)) return false;
            } else if (String(c._id) !== String(query._id)) {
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

    vi.spyOn(Company, 'create').mockImplementation(async (doc) => {
      const rec = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        save: async function () {
          return this;
        },
      };
      companies.push(rec);
      return rec;
    });

    vi.spyOn(FixedDeposit, 'find').mockImplementation((query) => {
      const list = fds.filter(
        (fd) =>
          String(fd.familyId) === String(query.familyId) &&
          (!query.ownershipType || fd.ownershipType === query.ownershipType) &&
          (!query.status || fd.status === query.status)
      );
      return { lean: async () => list };
    });

    vi.spyOn(FixedDeposit, 'countDocuments').mockImplementation(async (query) => {
      return fds.filter(
        (fd) =>
          String(fd.familyId) === String(query.familyId) &&
          String(fd.companyId) === String(query.companyId) &&
          fd.status === query.status
      ).length;
    });
  });

  it('creates company with linked member and rejects duplicate name', async () => {
    const payload = {
      name: 'Veradata Technologies (OPC) Pvt Ltd',
      type: 'OPC Private Limited',
      pan: 'ABCDE1234F',
      address: '101 Demo Street',
      city: 'Mumbai',
      members: [{ memberId: String(members[0]._id), role: 'Director' }],
    };

    const res = await request(app).post('/api/companies').set('Cookie', cookie).send(payload);
    expect(res.status).toBe(201);
    expect(res.body.company.members[0].name).toBe('Vikram Shah');

    const dup = await request(app).post('/api/companies').set('Cookie', cookie).send(payload);
    expect(dup.status).toBe(409);
  });

  it('rejects bad PAN, duplicate member, and cross-family memberId', async () => {
    const badPan = await request(app)
      .post('/api/companies')
      .set('Cookie', cookie)
      .send({
        name: 'Bad Co',
        type: 'LLP',
        pan: 'BAD',
        address: '101 Demo',
        members: [{ memberId: String(members[0]._id), role: 'Partner' }],
      });
    expect(badPan.status).toBe(400);
    expect(badPan.body.error.fields.pan).toBeTruthy();

    const dupMember = await request(app)
      .post('/api/companies')
      .set('Cookie', cookie)
      .send({
        name: 'Dup Co',
        type: 'LLP',
        pan: 'ABCDE1234F',
        address: '101 Demo',
        members: [
          { memberId: String(members[0]._id), role: 'Director' },
          { memberId: String(members[0]._id), role: 'Shareholder' },
        ],
      });
    expect(dupMember.status).toBe(400);
    expect(dupMember.body.error.fields.members).toMatch(/twice/);

    const crossFamily = await request(app)
      .post('/api/companies')
      .set('Cookie', cookie)
      .send({
        name: 'Cross Co',
        type: 'LLP',
        pan: 'ABCDE1234F',
        address: '101 Demo',
        members: [{ memberId: String(members[1]._id), role: 'Director' }],
      });
    expect(crossFamily.status).toBe(400);
    expect(crossFamily.body.error.fields.members).toMatch(/belong to your family/);
  });

  it('blocks setting Inactive while company has Active FDs and totals FDs in GET', async () => {
    const coId = new mongoose.Types.ObjectId();
    companies.push({
      _id: coId,
      familyId,
      name: 'Veradata Technologies (OPC) Pvt Ltd',
      type: 'OPC Private Limited',
      pan: 'ABCDE1234F',
      address: '101 Demo Street',
      city: 'Mumbai',
      status: 'Active',
      members: [{ memberId: members[0]._id, role: 'Director' }],
      save: async function () {
        return this;
      },
    });
    fds.push({
      familyId,
      ownershipType: 'Company',
      companyId: coId,
      amount: d128('2500000.00'),
      status: 'Active',
    });

    const list = await request(app).get('/api/companies').set('Cookie', cookie);
    expect(list.status).toBe(200);
    expect(list.body.companies[0].fdCount).toBe(1);
    expect(list.body.companies[0].fdTotal).toBe('2500000.00');

    const block = await request(app)
      .put(`/api/companies/${coId}`)
      .set('Cookie', cookie)
      .send({
        name: 'Veradata Technologies (OPC) Pvt Ltd',
        type: 'OPC Private Limited',
        pan: 'ABCDE1234F',
        address: '101 Demo Street',
        city: 'Mumbai',
        status: 'Inactive',
        members: [{ memberId: String(members[0]._id), role: 'Director' }],
      });
    expect(block.status).toBe(409);
    expect(block.body.error.fields.status).toMatch(/Active FDs/);
  });
});
