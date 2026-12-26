import express from 'express';
import mongoose from 'mongoose';
import Decimal from 'decimal.js';
import {
  Company,
  FamilyMember,
  FixedDeposit,
  COMPANY_TYPES,
  COMPANY_STATUSES,
  COMPANY_ROLES,
} from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError, isDuplicateKeyError } from '../errors.js';

const router = express.Router();
router.use(requireAuth);

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function validateCompanyInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const type = typeof body?.type === 'string' ? body.type.trim() : '';
  const pan = typeof body?.pan === 'string' ? body.pan.trim().toUpperCase() : '';
  const address = typeof body?.address === 'string' ? body.address.trim() : '';
  const city = typeof body?.city === 'string' ? body.city.trim() : '';
  const status = typeof body?.status === 'string' && body.status ? body.status.trim() : 'Active';
  const rawMembers = Array.isArray(body?.members) ? body.members : [];

  const fields = {};
  if (!name) {
    fields.name = 'Company name is required';
  }
  if (!COMPANY_TYPES.includes(type)) {
    fields.type = 'Select a valid company type';
  }
  if (!PAN_REGEX.test(pan)) {
    fields.pan = 'PAN must match format AAAAA9999A';
  }
  if (!address) {
    fields.address = 'Registered address is required';
  }
  if (!COMPANY_STATUSES.includes(status)) {
    fields.status = 'Status must be Active or Inactive';
  }

  const members = [];
  const seenIds = new Set();
  if (rawMembers.length === 0) {
    fields.members = 'Link at least one family member';
  } else {
    for (const row of rawMembers) {
      const memberId = typeof row?.memberId === 'string' ? row.memberId.trim() : '';
      const role = typeof row?.role === 'string' ? row.role.trim() : '';
      if (!memberId || !mongoose.Types.ObjectId.isValid(memberId)) {
        fields.members = 'Each linked row must select a valid family member';
        break;
      }
      if (!COMPANY_ROLES.includes(role)) {
        fields.members = 'Each linked row must have a valid role';
        break;
      }
      if (seenIds.has(memberId)) {
        fields.members = 'A family member cannot be linked twice to the same company';
        break;
      }
      seenIds.add(memberId);
      members.push({ memberId, role });
    }
  }

  return { fields, data: { name, type, pan, address, city, status, members } };
}

function serializeCompany(company, memberMap, stats = { fdCount: 0, fdTotal: '0.00' }) {
  return {
    id: String(company._id),
    name: company.name,
    type: company.type,
    pan: company.pan,
    address: company.address,
    city: company.city || '',
    status: company.status,
    members: (company.members || []).map((m) => {
      const memberId = String(m.memberId);
      const found = memberMap.get(memberId);
      return {
        memberId,
        name: found?.name || 'Unknown member',
        role: m.role,
      };
    }),
    fdCount: stats.fdCount,
    fdTotal: stats.fdTotal,
  };
}

async function verifyFamilyMembers(familyId, members) {
  const ids = members.map((m) => m.memberId);
  const found = await FamilyMember.find({ familyId, _id: { $in: ids } }).lean();
  const map = new Map(found.map((m) => [String(m._id), m]));
  const missing = ids.filter((id) => !map.has(id));
  return { valid: missing.length === 0, memberMap: map };
}

router.get('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const [companies, familyMembers, activeFds] = await Promise.all([
      Company.find({ familyId }).sort({ createdAt: 1 }).lean(),
      FamilyMember.find({ familyId }).lean(),
      FixedDeposit.find({ familyId, ownershipType: 'Company', status: 'Active' }).lean(),
    ]);

    const memberMap = new Map(familyMembers.map((m) => [String(m._id), m]));
    const countMap = new Map();
    const totalMap = new Map();

    for (const fd of activeFds) {
      if (!fd.companyId) continue;
      const key = String(fd.companyId);
      const amt = new Decimal(fd.amount.toString());
      countMap.set(key, (countMap.get(key) || 0) + 1);
      totalMap.set(key, (totalMap.get(key) || new Decimal(0)).plus(amt));
    }

    const result = companies.map((c) => {
      const id = String(c._id);
      const fdCount = countMap.get(id) || 0;
      const fdTotal = (totalMap.get(id) || new Decimal(0))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2);
      return serializeCompany(c, memberMap, { fdCount, fdTotal });
    });

    return res.json({ companies: result });
  } catch (err) {
    console.error('GET /api/companies error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load companies' });
  }
});

router.post('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { fields, data } = validateCompanyInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const { valid, memberMap } = await verifyFamilyMembers(familyId, data.members);
    if (!valid) {
      return sendError(res, 400, 'VALIDATION', {
        fields: { members: 'One or more selected members do not belong to your family' },
      });
    }

    const existing = await Company.findOne({ familyId, name: data.name }).lean();
    if (existing) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { name: 'A company with this name already exists' },
      });
    }

    const company = await Company.create({ familyId, ...data });
    return res.status(201).json({ company: serializeCompany(company, memberMap) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { name: 'A company with this name already exists' },
      });
    }
    console.error('POST /api/companies error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to save company' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Company not found' });
    }

    const company = await Company.findOne({ _id: id, familyId });
    if (!company) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Company not found' });
    }

    const { fields, data } = validateCompanyInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    const { valid, memberMap } = await verifyFamilyMembers(familyId, data.members);
    if (!valid) {
      return sendError(res, 400, 'VALIDATION', {
        fields: { members: 'One or more selected members do not belong to your family' },
      });
    }

    const dup = await Company.findOne({
      familyId,
      name: data.name,
      _id: { $ne: company._id },
    }).lean();
    if (dup) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { name: 'A company with this name already exists' },
      });
    }

    if (data.status === 'Inactive' && company.status !== 'Inactive') {
      const activeFdCount = await FixedDeposit.countDocuments({
        familyId,
        companyId: company._id,
        status: 'Active',
      });
      if (activeFdCount > 0) {
        return sendError(res, 409, 'CONFLICT', {
          fields: { status: 'Cannot mark Inactive while the company has Active FDs' },
        });
      }
    }

    Object.assign(company, data);
    await company.save();
    return res.json({ company: serializeCompany(company, memberMap) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return sendError(res, 409, 'DUPLICATE', {
        fields: { name: 'A company with this name already exists' },
      });
    }
    console.error('PUT /api/companies/:id error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to update company' });
  }
});

export default router;
