import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { User, FamilyMember, Company, FixedDeposit, Counter } from './models/index.js';
import { calculateFd } from './calc.js';

const d128 = (v) => mongoose.Types.Decimal128.fromString(String(v));

async function upsertMember(familyId, data) {
  let doc = await FamilyMember.findOne({ familyId, name: data.name });
  if (!doc) {
    doc = await FamilyMember.create({ familyId, ...data });
  }
  return doc;
}

async function upsertCompany(familyId, data) {
  let doc = await Company.findOne({ familyId, name: data.name });
  if (!doc) {
    doc = await Company.create({ familyId, ...data });
  }
  return doc;
}

async function upsertFd(familyId, spec) {
  const existing = await FixedDeposit.findOne({
    familyId,
    bank: spec.bank,
    fdNumber: spec.fdNumber,
  });
  if (existing) return existing;

  const calc = calculateFd({
    amount: spec.amount,
    interestRate: spec.interestRate,
    tenureYears: spec.tenureYears,
    tenureMonths: spec.tenureMonths,
    interestType: spec.interestType,
    bookingDate: spec.bookingDate,
  });

  return FixedDeposit.create({
    familyId,
    seqNo: spec.seqNo,
    ownershipType: spec.ownershipType,
    holders: spec.holders,
    companyId: spec.companyId || null,
    bank: spec.bank,
    fdNumber: spec.fdNumber,
    amount: d128(spec.amount),
    bookingDate: spec.bookingDate,
    tenureYears: spec.tenureYears,
    tenureMonths: spec.tenureMonths,
    interestRate: d128(spec.interestRate),
    interestType: spec.interestType,
    maturityDate: calc.maturityDate,
    expectedInterest: d128(calc.expectedInterest),
    maturityValue: d128(calc.maturityValue),
    status: 'Active',
    remarks: spec.remarks || '',
    nominee: spec.nominee || null,
  });
}

async function seed() {
  if (config.nodeEnv === 'production') {
    console.error('Refusing to run seed script when NODE_ENV=production.');
    process.exit(1);
  }

  if (!config.seedPassword || config.seedPassword.length < 8) {
    console.error('SEED_PASSWORD must be set in .env (at least 8 characters).');
    process.exit(1);
  }

  await mongoose.connect(config.mongodbUri);

  const adminEmail = 'vikram@shahfamily.example';
  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    const passwordHash = await bcrypt.hash(config.seedPassword, 10);
    admin = await User.create({
      name: 'Vikram Shah',
      email: adminEmail,
      passwordHash,
    });
  }
  const familyId = admin._id;

  const vikram = await upsertMember(familyId, {
    name: 'Vikram Shah',
    relationship: 'Self',
    dob: '1980-05-15',
    phone: '9820000001',
    email: 'vikram@shahfamily.example',
    status: 'Active',
  });
  const bhakti = await upsertMember(familyId, {
    name: 'Bhakti Shah',
    relationship: 'Spouse',
    dob: '1983-08-22',
    phone: '9820000002',
    email: 'bhakti@shahfamily.example',
    status: 'Active',
  });
  await upsertMember(familyId, {
    name: 'Manan Shah',
    relationship: 'Son',
    dob: '2010-03-10',
    status: 'Active',
  });
  await upsertMember(familyId, {
    name: 'Vivaan Shah',
    relationship: 'Son',
    dob: '2014-11-04',
    status: 'Active',
  });

  const veradata = await upsertCompany(familyId, {
    name: 'Veradata Technologies (OPC) Pvt Ltd',
    type: 'OPC Private Limited',
    pan: 'ABCDE1234F',
    address: '101 Demo Business Park, Andheri East',
    city: 'Mumbai',
    status: 'Active',
    members: [{ memberId: vikram._id, role: 'Director' }],
  });

  await upsertFd(familyId, {
    seqNo: 1,
    ownershipType: 'Individual',
    holders: [{ memberId: bhakti._id, order: 1 }],
    bank: 'SBI',
    fdNumber: 'SBI-DEMO-001',
    amount: '500000.00',
    bookingDate: '2026-04-01',
    tenureYears: 2,
    tenureMonths: 0,
    interestRate: '7.00',
    interestType: 'Cumulative',
    nominee: { name: 'Manan Shah', relationship: 'Son' },
  });

  await upsertFd(familyId, {
    seqNo: 2,
    ownershipType: 'Joint',
    holders: [
      { memberId: vikram._id, order: 1 },
      { memberId: bhakti._id, order: 2 },
    ],
    bank: 'HDFC Bank',
    fdNumber: 'HDFC-DEMO-002',
    amount: '1000000.00',
    bookingDate: '2026-07-15',
    tenureYears: 1,
    tenureMonths: 0,
    interestRate: '7.25',
    interestType: 'Non-cumulative',
    nominee: { name: 'Vivaan Shah', relationship: 'Son' },
  });

  await upsertFd(familyId, {
    seqNo: 3,
    ownershipType: 'Company',
    holders: [],
    companyId: veradata._id,
    bank: 'ICICI Bank',
    fdNumber: 'ICICI-DEMO-003',
    amount: '2500000.00',
    bookingDate: '2026-06-01',
    tenureYears: 1,
    tenureMonths: 6,
    interestRate: '7.10',
    interestType: 'Cumulative',
  });

  const counter = await Counter.findOne({ familyId });
  if (!counter) {
    await Counter.create({ familyId, seq: 3 });
  } else if (counter.seq < 3) {
    counter.seq = 3;
    await counter.save();
  }

  console.log(`Seed complete for Shah family (${adminEmail}).`);
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await mongoose.disconnect();
  process.exit(1);
});
