import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import {
  User,
  FamilyMember,
  Company,
  FixedDeposit,
  LoginAttempt,
  Counter,
} from '../src/models/index.js';

const oid = () => new mongoose.Types.ObjectId();
const d128 = (v) => mongoose.Types.Decimal128.fromString(String(v));

function hasUniqueIndex(schema, keys) {
  return schema.indexes().some(([fields, opts]) => {
    if (!opts?.unique) return false;
    const fieldKeys = Object.keys(fields);
    return (
      fieldKeys.length === Object.keys(keys).length &&
      Object.entries(keys).every(([k, v]) => fields[k] === v)
    );
  });
}

describe('Unique index definitions', () => {
  it('defines all required unique indexes', () => {
    expect(hasUniqueIndex(User.schema, { email: 1 })).toBe(true);
    expect(hasUniqueIndex(Company.schema, { familyId: 1, name: 1 })).toBe(true);
    expect(hasUniqueIndex(FixedDeposit.schema, { familyId: 1, bank: 1, fdNumber: 1 })).toBe(true);
    expect(hasUniqueIndex(FixedDeposit.schema, { familyId: 1, seqNo: 1 })).toBe(true);
    expect(hasUniqueIndex(LoginAttempt.schema, { email: 1, ip: 1 })).toBe(true);
    expect(hasUniqueIndex(Counter.schema, { familyId: 1 })).toBe(true);
  });
});

describe('User model validation', () => {
  it('accepts a valid user and rejects bad email', async () => {
    const valid = new User({
      name: 'Vikram Shah',
      email: 'VIKRAM@EXAMPLE.COM',
      passwordHash: 'hash',
    });
    await expect(valid.validate()).resolves.toBeUndefined();
    expect(valid.email).toBe('vikram@example.com');

    const invalid = new User({ name: 'Vikram', email: 'not-an-email', passwordHash: 'hash' });
    await expect(invalid.validate()).rejects.toThrow(/Invalid email/);
  });
});

describe('FamilyMember model validation', () => {
  it('validates relationship, phone, email, and name length', async () => {
    const valid = new FamilyMember({
      familyId: oid(),
      name: 'Bhakti Shah',
      relationship: 'Spouse',
      dob: '1985-05-12',
      phone: '9876543210',
      email: 'bhakti@example.com',
    });
    await expect(valid.validate()).resolves.toBeUndefined();
    expect(valid.status).toBe('Active');

    const badPhone = new FamilyMember({
      familyId: oid(),
      name: 'Bhakti Shah',
      relationship: 'Spouse',
      dob: '1985-05-12',
      phone: '1234567890',
    });
    await expect(badPhone.validate()).rejects.toThrow(/10 digits starting with 6-9/);

    const shortName = new FamilyMember({
      familyId: oid(),
      name: 'A',
      relationship: 'Son',
      dob: '2010-01-01',
    });
    await expect(shortName.validate()).rejects.toThrow();
  });
});

describe('Company model validation', () => {
  it('validates PAN, at least one member, and no duplicate members', async () => {
    const m1 = oid();
    const valid = new Company({
      familyId: oid(),
      name: 'Veradata Technologies (OPC) Pvt Ltd',
      type: 'OPC Private Limited',
      pan: 'ABCDE1234F',
      address: '101 Demo Street',
      city: 'Mumbai',
      members: [{ memberId: m1, role: 'Director' }],
    });
    await expect(valid.validate()).resolves.toBeUndefined();

    const badPan = new Company({
      familyId: oid(),
      name: 'Bad Co',
      type: 'LLP',
      pan: '12345',
      address: '101 Demo Street',
      members: [{ memberId: m1, role: 'Partner' }],
    });
    await expect(badPan.validate()).rejects.toThrow(/PAN/);

    const dupMember = new Company({
      familyId: oid(),
      name: 'Dup Co',
      type: 'LLP',
      pan: 'ABCDE1234F',
      address: '101 Demo Street',
      members: [
        { memberId: m1, role: 'Director' },
        { memberId: m1, role: 'Shareholder' },
      ],
    });
    await expect(dupMember.validate()).rejects.toThrow(/cannot be linked twice/);

    const noMembers = new Company({
      familyId: oid(),
      name: 'Empty Co',
      type: 'LLP',
      pan: 'ABCDE1234F',
      address: '101 Demo Street',
      members: [],
    });
    await expect(noMembers.validate()).rejects.toThrow(/At least one linked member/);
  });
});

describe('FixedDeposit model validation', () => {
  const base = () => ({
    familyId: oid(),
    seqNo: 1,
    bank: 'SBI',
    fdNumber: 'SBI-0001',
    amount: d128('500000.00'),
    bookingDate: '2026-04-01',
    tenureYears: 2,
    tenureMonths: 0,
    interestRate: d128('7.00'),
    interestType: 'Cumulative',
    maturityDate: '2028-04-01',
    expectedInterest: d128('74440.91'),
    maturityValue: d128('574440.91'),
  });

  it('stores money as Decimal128 and validates Individual, Joint, and Company rules', async () => {
    const m1 = oid();
    const m2 = oid();
    const c1 = oid();

    const ind = new FixedDeposit({
      ...base(),
      ownershipType: 'Individual',
      holders: [{ memberId: m1, order: 1 }],
      nominee: { name: 'Manan Shah', relationship: 'Son' },
    });
    await expect(ind.validate()).resolves.toBeUndefined();
    expect(ind.amount).toBeInstanceOf(mongoose.Types.Decimal128);

    const jointOne = new FixedDeposit({
      ...base(),
      ownershipType: 'Joint',
      holders: [{ memberId: m1, order: 1 }],
    });
    await expect(jointOne.validate()).rejects.toThrow(/at least 2 holders/);

    const jointDup = new FixedDeposit({
      ...base(),
      ownershipType: 'Joint',
      holders: [
        { memberId: m1, order: 1 },
        { memberId: m1, order: 2 },
      ],
    });
    await expect(jointDup.validate()).rejects.toThrow(/distinct/);

    const jointOk = new FixedDeposit({
      ...base(),
      ownershipType: 'Joint',
      holders: [
        { memberId: m1, order: 1 },
        { memberId: m2, order: 2 },
      ],
    });
    await expect(jointOk.validate()).resolves.toBeUndefined();

    const companyOk = new FixedDeposit({
      ...base(),
      ownershipType: 'Company',
      companyId: c1,
      holders: [],
      nominee: null,
    });
    await expect(companyOk.validate()).resolves.toBeUndefined();

    const companyWithNominee = new FixedDeposit({
      ...base(),
      ownershipType: 'Company',
      companyId: c1,
      holders: [],
      nominee: { name: 'Manan', relationship: 'Son' },
    });
    await expect(companyWithNominee.validate()).rejects.toThrow(/Company FD cannot have a nominee/);
  });

  it('rejects zero amount, zero total tenure, and bad interest rate', async () => {
    const m1 = oid();

    const zeroAmt = new FixedDeposit({
      ...base(),
      amount: d128('0'),
      ownershipType: 'Individual',
      holders: [{ memberId: m1, order: 1 }],
    });
    await expect(zeroAmt.validate()).rejects.toThrow(/greater than 0/);

    const zeroTenure = new FixedDeposit({
      ...base(),
      tenureYears: 0,
      tenureMonths: 0,
      ownershipType: 'Individual',
      holders: [{ memberId: m1, order: 1 }],
    });
    await expect(zeroTenure.validate()).rejects.toThrow(/at least 1 month/);

    const badRate = new FixedDeposit({
      ...base(),
      interestRate: d128('25.00'),
      ownershipType: 'Individual',
      holders: [{ memberId: m1, order: 1 }],
    });
    await expect(badRate.validate()).rejects.toThrow(/0\.01 and 20\.00/);
  });
});
