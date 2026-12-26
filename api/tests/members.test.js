import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { FamilyMember, FixedDeposit } from '../src/models/index.js';
import { AUTH_COOKIE_NAME, signAuthToken } from '../src/middleware/auth.js';

const d128 = (v) => mongoose.Types.Decimal128.fromString(String(v));

function makeCookie(userId, name = 'Vikram Shah') {
  const token = signAuthToken({ _id: userId, name, email: 'vikram@example.com' });
  return `${AUTH_COOKIE_NAME}=${token}`;
}

describe('Family Members API (/api/members)', () => {
  let familyId;
  let otherFamilyId;
  let cookie;
  let members;
  let fds;

  beforeEach(() => {
    vi.restoreAllMocks();
    config.jwtSecret = 'test-secret-for-vitest-only-at-least-32-chars';
    familyId = new mongoose.Types.ObjectId();
    otherFamilyId = new mongoose.Types.ObjectId();
    cookie = makeCookie(familyId);
    members = [];
    fds = [];

    vi.spyOn(FamilyMember, 'find').mockImplementation((query) => {
      const list = members.filter((m) => String(m.familyId) === String(query.familyId));
      return {
        sort: () => ({ lean: async () => list.map((m) => ({ ...m })) }),
        lean: async () => list.map((m) => ({ ...m })),
      };
    });

    vi.spyOn(FamilyMember, 'findOne').mockImplementation((query) => {
      const found =
        members.find((m) => {
          if (query.familyId && String(m.familyId) !== String(query.familyId)) return false;
          if (query._id) {
            if (typeof query._id === 'object' && query._id.$ne) {
              if (String(m._id) === String(query._id.$ne)) return false;
            } else if (String(m._id) !== String(query._id)) {
              return false;
            }
          }
          if (query.relationship && m.relationship !== query.relationship) return false;
          return true;
        }) || null;

      return {
        lean: async () => (found ? { ...found } : null),
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    });

    vi.spyOn(FamilyMember, 'create').mockImplementation(async (doc) => {
      const record = {
        _id: new mongoose.Types.ObjectId(),
        ...doc,
        save: async function () {
          return this;
        },
      };
      members.push(record);
      return record;
    });

    vi.spyOn(FixedDeposit, 'find').mockImplementation((query) => {
      const list = fds.filter(
        (fd) =>
          String(fd.familyId) === String(query.familyId) &&
          (!query.status || fd.status === query.status)
      );
      return { lean: async () => list };
    });
  });

  it('creates members and rejects a second Self', async () => {
    const first = await request(app)
      .post('/api/members')
      .set('Cookie', cookie)
      .send({ name: 'Vikram Shah', relationship: 'Self', dob: '1980-01-15' });
    expect(first.status).toBe(201);
    expect(first.body.member.status).toBe('Active');

    const secondSelf = await request(app)
      .post('/api/members')
      .set('Cookie', cookie)
      .send({ name: 'Another Self', relationship: 'Self', dob: '1985-02-10' });
    expect(secondSelf.status).toBe(409);
    expect(secondSelf.body.error.fields.relationship).toMatch(/Only one/);
  });

  it('rejects future DOB, short name, and bad phone', async () => {
    const res = await request(app)
      .post('/api/members')
      .set('Cookie', cookie)
      .send({ name: 'A', relationship: 'Son', dob: '2099-01-01', phone: '12345' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.name).toBeTruthy();
    expect(res.body.error.fields.dob).toBeTruthy();
    expect(res.body.error.fields.phone).toBeTruthy();
  });

  it('returns 404 when editing another family member', async () => {
    const otherId = new mongoose.Types.ObjectId();
    members.push({
      _id: otherId,
      familyId: otherFamilyId,
      name: 'Other Member',
      relationship: 'Self',
      dob: '1980-01-01',
      status: 'Active',
      save: async function () {
        return this;
      },
    });

    const res = await request(app)
      .put(`/api/members/${otherId}`)
      .set('Cookie', cookie)
      .send({ name: 'Hacked', relationship: 'Spouse', dob: '1980-01-01' });
    expect(res.status).toBe(404);
  });

  it('computes fdCount, fdTotal, and nomineeOn for Active FDs', async () => {
    const vikramId = new mongoose.Types.ObjectId();
    const bhaktiId = new mongoose.Types.ObjectId();
    const mananId = new mongoose.Types.ObjectId();
    members.push(
      {
        _id: vikramId,
        familyId,
        name: 'Vikram Shah',
        relationship: 'Self',
        dob: '1980-01-01',
        status: 'Active',
      },
      {
        _id: bhaktiId,
        familyId,
        name: 'Bhakti Shah',
        relationship: 'Spouse',
        dob: '1982-01-01',
        status: 'Active',
      },
      {
        _id: mananId,
        familyId,
        name: 'Manan Shah',
        relationship: 'Son',
        dob: '2010-01-01',
        status: 'Active',
      }
    );
    fds.push(
      {
        familyId,
        seqNo: 1,
        ownershipType: 'Individual',
        holders: [{ memberId: bhaktiId, order: 1 }],
        amount: d128('500000.00'),
        status: 'Active',
        nominee: { name: 'Manan Shah', relationship: 'Son' },
      },
      {
        familyId,
        seqNo: 2,
        ownershipType: 'Joint',
        holders: [
          { memberId: vikramId, order: 1 },
          { memberId: bhaktiId, order: 2 },
        ],
        amount: d128('1000000.00'),
        status: 'Active',
      }
    );

    const res = await request(app).get('/api/members').set('Cookie', cookie);
    expect(res.status).toBe(200);
    const vikram = res.body.members.find((m) => m.name === 'Vikram Shah');
    const bhakti = res.body.members.find((m) => m.name === 'Bhakti Shah');
    const manan = res.body.members.find((m) => m.name === 'Manan Shah');
    expect(vikram.fdCount).toBe(1);
    expect(vikram.fdTotal).toBe('1000000.00');
    expect(bhakti.fdCount).toBe(1);
    expect(bhakti.fdTotal).toBe('500000.00');
    expect(manan.fdCount).toBe(0);
    expect(manan.nomineeOn).toEqual(['FD-1']);
  });
});
