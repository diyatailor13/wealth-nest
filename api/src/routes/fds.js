import express from 'express';
import mongoose from 'mongoose';
import Decimal from 'decimal.js';
import {
  FixedDeposit,
  FamilyMember,
  Company,
  Counter,
  OWNERSHIP_TYPES,
  INTEREST_TYPES,
  FD_STATUSES,
} from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError, isDuplicateKeyError } from '../errors.js';
import { getTodayIST, isValidDateString } from '../dates.js';
import { calculateFd } from '../calc.js';

const router = express.Router();
router.use(requireAuth);

const d128 = (val) => mongoose.Types.Decimal128.fromString(String(val));

function formulaLabel(interestType) {
  return interestType === 'Cumulative'
    ? 'Compounded quarterly: A = P(1 + r/400)^(4t).'
    : 'Simple interest: I = P × r ÷ 100 × t.';
}

function parseDecimal(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (!cleaned) return null;
  try {
    const d = new Decimal(cleaned);
    if (!d.isFinite()) return null;
    return d;
  } catch {
    return null;
  }
}

function validateCalcFields(body) {
  const fields = {};

  const amount = parseDecimal(body?.amount);
  if (!amount || amount.lte(0)) {
    fields.amount = 'Amount must be greater than 0';
  }

  const bookingDate = typeof body?.bookingDate === 'string' ? body.bookingDate.trim() : '';
  if (!isValidDateString(bookingDate)) {
    fields.bookingDate = 'Enter a valid booking date (YYYY-MM-DD)';
  } else if (bookingDate > getTodayIST()) {
    fields.bookingDate = 'Booking date cannot be in the future';
  }

  const tenureYears = Number(body?.tenureYears ?? 0);
  const tenureMonths = Number(body?.tenureMonths ?? 0);
  if (!Number.isInteger(tenureYears) || tenureYears < 0) {
    fields.tenureYears = 'Tenure years must be a whole number (0 or more)';
  }
  if (!Number.isInteger(tenureMonths) || tenureMonths < 0 || tenureMonths > 11) {
    fields.tenureMonths = 'Tenure months must be a whole number between 0 and 11';
  } else if (
    Number.isInteger(tenureYears) &&
    tenureYears >= 0 &&
    tenureYears * 12 + tenureMonths < 1
  ) {
    fields.tenureMonths = 'Total tenure must be at least 1 month';
  }

  const interestRate = parseDecimal(body?.interestRate);
  if (
    !interestRate ||
    interestRate.lt('0.01') ||
    interestRate.gt('20.00') ||
    interestRate.decimalPlaces() > 2
  ) {
    fields.interestRate = 'Interest rate must be 0.01 to 20.00 with up to 2 decimals';
  }

  const interestType = typeof body?.interestType === 'string' ? body.interestType.trim() : '';
  if (!INTEREST_TYPES.includes(interestType)) {
    fields.interestType = 'Select Cumulative or Non-cumulative';
  }

  return {
    fields,
    data: {
      amount: amount ? amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2) : null,
      bookingDate,
      tenureYears,
      tenureMonths,
      interestRate: interestRate ? interestRate.toDecimalPlaces(2).toFixed(2) : null,
      interestType,
    },
  };
}

function validateFdInput(body) {
  const calcValidation = validateCalcFields(body);
  const fields = { ...calcValidation.fields };

  const ownershipType = typeof body?.ownershipType === 'string' ? body.ownershipType.trim() : '';
  if (!OWNERSHIP_TYPES.includes(ownershipType)) {
    fields.ownershipType = 'Select Individual, Joint, or Company';
  }

  const bank = typeof body?.bank === 'string' ? body.bank.trim() : '';
  if (!bank) fields.bank = 'Bank name is required';

  const fdNumber = typeof body?.fdNumber === 'string' ? body.fdNumber.trim() : '';
  if (!fdNumber) fields.fdNumber = 'FD number is required';

  const status = typeof body?.status === 'string' && body.status ? body.status.trim() : 'Active';
  if (!FD_STATUSES.includes(status)) {
    fields.status = 'Status must be Active, Matured, or Closed';
  }

  const remarks = typeof body?.remarks === 'string' ? body.remarks.trim() : '';
  if (remarks.length > 500) {
    fields.remarks = 'Remarks cannot exceed 500 characters';
  }

  const rawHolders = Array.isArray(body?.holders) ? body.holders : [];
  const holders = [];
  let companyId = null;
  let nominee = null;

  if (ownershipType === 'Individual') {
    if (rawHolders.length !== 1) {
      fields.holders = 'Select exactly 1 holder for an Individual FD';
    } else {
      const id = String(rawHolders[0]?.memberId || rawHolders[0] || '').trim();
      if (!mongoose.Types.ObjectId.isValid(id)) {
        fields.holders = 'Select a valid family member';
      } else {
        holders.push({ memberId: id, order: 1 });
      }
    }
  } else if (ownershipType === 'Joint') {
    if (rawHolders.length < 2) {
      fields.holders = 'Select at least 2 different holders for a Joint FD';
    } else {
      const seen = new Set();
      for (let i = 0; i < rawHolders.length; i++) {
        const id = String(rawHolders[i]?.memberId || rawHolders[i] || '').trim();
        if (!mongoose.Types.ObjectId.isValid(id)) {
          fields.holders = 'Each holder must be a valid family member';
          break;
        }
        if (seen.has(id)) {
          fields.holders = 'Joint FD holders must be different';
          break;
        }
        seen.add(id);
        holders.push({ memberId: id, order: i + 1 });
      }
    }
  } else if (ownershipType === 'Company') {
    const rawCompanyId = typeof body?.companyId === 'string' ? body.companyId.trim() : '';
    if (!mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      fields.companyId = 'Select a valid company';
    } else {
      companyId = rawCompanyId;
    }
    if (rawHolders.length > 0) {
      fields.holders = 'Company FDs cannot have individual holders';
    }
    if (body?.nominee && (body.nominee.name?.trim() || body.nominee.relationship?.trim())) {
      fields.nominee = 'Nominee is not used for company FDs';
    }
  }

  if (ownershipType === 'Individual' || ownershipType === 'Joint') {
    const nomName = typeof body?.nominee?.name === 'string' ? body.nominee.name.trim() : '';
    const nomRel =
      typeof body?.nominee?.relationship === 'string' ? body.nominee.relationship.trim() : '';
    if (nomName || nomRel) {
      if (!nomName || !nomRel) {
        fields.nominee = 'Provide both nominee name and relationship';
      } else {
        nominee = { name: nomName, relationship: nomRel };
      }
    }
  }

  return {
    fields,
    data: {
      ...calcValidation.data,
      ownershipType,
      holders,
      companyId,
      bank,
      fdNumber,
      status,
      remarks,
      nominee,
    },
  };
}

function serializeFd(fd, memberMap, companyMap) {
  const holders = [...(fd.holders || [])]
    .sort((a, b) => a.order - b.order)
    .map((h) => {
      const id = String(h.memberId);
      return {
        memberId: id,
        order: h.order,
        name: memberMap.get(id)?.name || 'Unknown member',
      };
    });

  let company = null;
  if (fd.companyId) {
    const cid = String(fd.companyId);
    const found = companyMap.get(cid);
    if (found) {
      company = {
        id: cid,
        name: found.name,
        members: (found.members || []).map((m) => ({
          memberId: String(m.memberId),
          name: memberMap.get(String(m.memberId))?.name || 'Unknown member',
          role: m.role,
        })),
      };
    }
  }

  return {
    id: String(fd._id),
    seqNo: fd.seqNo,
    label: `FD-${fd.seqNo}`,
    ownershipType: fd.ownershipType,
    holders,
    companyId: fd.companyId ? String(fd.companyId) : null,
    company,
    bank: fd.bank,
    fdNumber: fd.fdNumber,
    amount: fd.amount?.toString(),
    bookingDate: fd.bookingDate,
    tenureYears: fd.tenureYears,
    tenureMonths: fd.tenureMonths,
    interestRate: fd.interestRate?.toString(),
    interestType: fd.interestType,
    maturityDate: fd.maturityDate,
    expectedInterest: fd.expectedInterest?.toString(),
    maturityValue: fd.maturityValue?.toString(),
    status: fd.status,
    remarks: fd.remarks || '',
    nominee: fd.nominee ? { name: fd.nominee.name, relationship: fd.nominee.relationship } : null,
  };
}

async function verifyReferences(familyId, data, requireActive) {
  const memberIds = data.holders.map((h) => h.memberId);
  if (memberIds.length > 0) {
    const members = await FamilyMember.find({ familyId, _id: { $in: memberIds } }).lean();
    if (members.length !== memberIds.length) {
      return { holders: 'One or more selected members do not belong to your family' };
    }
    if (requireActive && members.some((m) => m.status !== 'Active')) {
      return { holders: 'New FDs can only use Active family members' };
    }
  }

  if (data.companyId) {
    const company = await Company.findOne({ _id: data.companyId, familyId }).lean();
    if (!company) {
      return { companyId: 'Selected company does not belong to your family' };
    }
    if (requireActive && company.status !== 'Active') {
      return { companyId: 'New FDs can only use Active companies' };
    }
  }

  return null;
}

router.post('/calculate', (req, res) => {
  const { fields, data } = validateCalcFields(req.body);
  if (Object.keys(fields).length > 0) {
    return sendError(res, 400, 'VALIDATION', { fields });
  }

  const result = calculateFd({
    amount: data.amount,
    interestRate: data.interestRate,
    tenureYears: data.tenureYears,
    tenureMonths: data.tenureMonths,
    interestType: data.interestType,
    bookingDate: data.bookingDate,
  });

  return res.json({
    ...result,
    formula: formulaLabel(data.interestType),
  });
});

router.get('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { memberId, companyId, bank, ownershipType, status } = req.query;

    const query = { familyId };
    if (memberId && mongoose.Types.ObjectId.isValid(String(memberId))) {
      query['holders.memberId'] = memberId;
    } else if (memberId) {
      return res.json({ fds: [], totals: { amount: '0.00', maturityValue: '0.00' }, banks: [] });
    }
    if (companyId && mongoose.Types.ObjectId.isValid(String(companyId))) {
      query.companyId = companyId;
    } else if (companyId) {
      return res.json({ fds: [], totals: { amount: '0.00', maturityValue: '0.00' }, banks: [] });
    }
    if (bank) query.bank = String(bank);
    if (ownershipType) query.ownershipType = String(ownershipType);
    if (status && status !== 'All') query.status = String(status);

    const [fds, members, companies, allFamilyFds] = await Promise.all([
      FixedDeposit.find(query).sort({ maturityDate: 1, seqNo: 1 }).lean(),
      FamilyMember.find({ familyId }).lean(),
      Company.find({ familyId }).lean(),
      FixedDeposit.find({ familyId }).select('bank').lean(),
    ]);

    const memberMap = new Map(members.map((m) => [String(m._id), m]));
    const companyMap = new Map(companies.map((c) => [String(c._id), c]));

    let totalAmount = new Decimal(0);
    let totalMaturity = new Decimal(0);
    for (const fd of fds) {
      totalAmount = totalAmount.plus(fd.amount.toString());
      totalMaturity = totalMaturity.plus(fd.maturityValue.toString());
    }

    const banks = [...new Set(allFamilyFds.map((f) => f.bank))].sort();

    return res.json({
      fds: fds.map((fd) => serializeFd(fd, memberMap, companyMap)),
      totals: {
        amount: totalAmount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
        maturityValue: totalMaturity.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      },
      banks,
    });
  } catch (err) {
    console.error('GET /api/fds error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load fixed deposits' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Fixed deposit not found' });
    }

    const [fd, members, companies] = await Promise.all([
      FixedDeposit.findOne({ _id: id, familyId }).lean(),
      FamilyMember.find({ familyId }).lean(),
      Company.find({ familyId }).lean(),
    ]);

    if (!fd) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Fixed deposit not found' });
    }

    const memberMap = new Map(members.map((m) => [String(m._id), m]));
    const companyMap = new Map(companies.map((c) => [String(c._id), c]));
    return res.json({ fd: serializeFd(fd, memberMap, companyMap) });
  } catch (err) {
    console.error('GET /api/fds/:id error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load fixed deposit' });
  }
});

router.post('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { fields, data } = validateFdInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const refError = await verifyReferences(familyId, data, true);
    if (refError) {
      return sendError(res, 400, 'VALIDATION', { fields: refError });
    }

    const dup = await FixedDeposit.findOne({
      familyId,
      bank: data.bank,
      fdNumber: data.fdNumber,
    }).lean();
    if (dup) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { fdNumber: 'This FD number already exists for this bank' },
      });
    }

    const calc = calculateFd({
      amount: data.amount,
      interestRate: data.interestRate,
      tenureYears: data.tenureYears,
      tenureMonths: data.tenureMonths,
      interestType: data.interestType,
      bookingDate: data.bookingDate,
    });

    const counter = await Counter.findOneAndUpdate(
      { familyId },
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );

    const fd = await FixedDeposit.create({
      familyId,
      seqNo: counter.seq,
      ownershipType: data.ownershipType,
      holders: data.holders,
      companyId: data.companyId,
      bank: data.bank,
      fdNumber: data.fdNumber,
      amount: d128(data.amount),
      bookingDate: data.bookingDate,
      tenureYears: data.tenureYears,
      tenureMonths: data.tenureMonths,
      interestRate: d128(data.interestRate),
      interestType: data.interestType,
      maturityDate: calc.maturityDate,
      expectedInterest: d128(calc.expectedInterest),
      maturityValue: d128(calc.maturityValue),
      status: data.status,
      remarks: data.remarks,
      nominee: data.nominee,
    });

    const [members, companies] = await Promise.all([
      FamilyMember.find({ familyId }).lean(),
      Company.find({ familyId }).lean(),
    ]);
    const memberMap = new Map(members.map((m) => [String(m._id), m]));
    const companyMap = new Map(companies.map((c) => [String(c._id), c]));

    return res.status(201).json({ fd: serializeFd(fd, memberMap, companyMap) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { fdNumber: 'This FD number already exists for this bank' },
      });
    }
    console.error('POST /api/fds error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to save fixed deposit' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Fixed deposit not found' });
    }

    const fd = await FixedDeposit.findOne({ _id: id, familyId });
    if (!fd) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Fixed deposit not found' });
    }

    const { fields, data } = validateFdInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const refError = await verifyReferences(familyId, data, false);
    if (refError) {
      return sendError(res, 400, 'VALIDATION', { fields: refError });
    }

    const dup = await FixedDeposit.findOne({
      familyId,
      bank: data.bank,
      fdNumber: data.fdNumber,
      _id: { $ne: fd._id },
    }).lean();
    if (dup) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { fdNumber: 'This FD number already exists for this bank' },
      });
    }

    const calc = calculateFd({
      amount: data.amount,
      interestRate: data.interestRate,
      tenureYears: data.tenureYears,
      tenureMonths: data.tenureMonths,
      interestType: data.interestType,
      bookingDate: data.bookingDate,
    });

    Object.assign(fd, {
      ownershipType: data.ownershipType,
      holders: data.holders,
      companyId: data.companyId,
      bank: data.bank,
      fdNumber: data.fdNumber,
      amount: d128(data.amount),
      bookingDate: data.bookingDate,
      tenureYears: data.tenureYears,
      tenureMonths: data.tenureMonths,
      interestRate: d128(data.interestRate),
      interestType: data.interestType,
      maturityDate: calc.maturityDate,
      expectedInterest: d128(calc.expectedInterest),
      maturityValue: d128(calc.maturityValue),
      status: data.status,
      remarks: data.remarks,
      nominee: data.nominee,
    });

    await fd.save();

    const [members, companies] = await Promise.all([
      FamilyMember.find({ familyId }).lean(),
      Company.find({ familyId }).lean(),
    ]);
    const memberMap = new Map(members.map((m) => [String(m._id), m]));
    const companyMap = new Map(companies.map((c) => [String(c._id), c]));

    return res.json({ fd: serializeFd(fd, memberMap, companyMap) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { fdNumber: 'This FD number already exists for this bank' },
      });
    }
    console.error('PUT /api/fds/:id error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to update fixed deposit' });
  }
});

export default router;
