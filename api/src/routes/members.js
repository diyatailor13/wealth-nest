import express from 'express';
import mongoose from 'mongoose';
import Decimal from 'decimal.js';
import { FamilyMember, FixedDeposit, RELATIONSHIPS, MEMBER_STATUSES } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError } from '../errors.js';
import { getTodayIST, isValidDateString } from '../dates.js';

const router = express.Router();
router.use(requireAuth);

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateMemberInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const relationship = typeof body?.relationship === 'string' ? body.relationship.trim() : '';
  const dob = typeof body?.dob === 'string' ? body.dob.trim() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const status = typeof body?.status === 'string' && body.status ? body.status.trim() : 'Active';

  const fields = {};
  if (name.length < 2 || name.length > 100) {
    fields.name = 'Name must be between 2 and 100 characters';
  }
  if (!RELATIONSHIPS.includes(relationship)) {
    fields.relationship = 'Select a valid relationship';
  }
  if (!isValidDateString(dob)) {
    fields.dob = 'Enter a valid date of birth (YYYY-MM-DD)';
  } else if (dob > getTodayIST()) {
    fields.dob = 'Date of birth cannot be in the future';
  }
  if (phone && !PHONE_REGEX.test(phone)) {
    fields.phone = 'Phone must be 10 digits starting with 6-9';
  }
  if (email && !EMAIL_REGEX.test(email)) {
    fields.email = 'Enter a valid email address';
  }
  if (!MEMBER_STATUSES.includes(status)) {
    fields.status = 'Status must be Active or Inactive';
  }

  return { fields, data: { name, relationship, dob, phone, email, status } };
}

function serializeMember(member, stats = { fdCount: 0, fdTotal: '0.00', nomineeOn: [] }) {
  return {
    id: String(member._id),
    name: member.name,
    relationship: member.relationship,
    dob: member.dob,
    phone: member.phone || '',
    email: member.email || '',
    status: member.status,
    fdCount: stats.fdCount,
    fdTotal: stats.fdTotal,
    nomineeOn: stats.nomineeOn,
  };
}

router.get('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const [members, activeFds] = await Promise.all([
      FamilyMember.find({ familyId }).sort({ createdAt: 1 }).lean(),
      FixedDeposit.find({ familyId, status: 'Active' }).lean(),
    ]);

    const countMap = new Map();
    const totalMap = new Map();
    const nomineeByName = new Map();

    for (const fd of activeFds) {
      const amt = new Decimal(fd.amount.toString());

      if (fd.ownershipType === 'Individual' && fd.holders?.length === 1) {
        const key = String(fd.holders[0].memberId);
        countMap.set(key, (countMap.get(key) || 0) + 1);
        totalMap.set(key, (totalMap.get(key) || new Decimal(0)).plus(amt));
      } else if (fd.ownershipType === 'Joint' && fd.holders?.length > 0) {
        const sorted = [...fd.holders].sort((a, b) => a.order - b.order);
        const key = String(sorted[0].memberId);
        countMap.set(key, (countMap.get(key) || 0) + 1);
        totalMap.set(key, (totalMap.get(key) || new Decimal(0)).plus(amt));
      }

      if (fd.nominee?.name) {
        const normName = fd.nominee.name.trim().toLowerCase();
        const labels = nomineeByName.get(normName) || [];
        labels.push(`FD-${fd.seqNo}`);
        nomineeByName.set(normName, labels);
      }
    }

    const result = members.map((m) => {
      const id = String(m._id);
      const fdCount = countMap.get(id) || 0;
      const fdTotal = (totalMap.get(id) || new Decimal(0))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2);
      const nomineeOn = nomineeByName.get(m.name.trim().toLowerCase()) || [];
      return serializeMember(m, { fdCount, fdTotal, nomineeOn });
    });

    return res.json({ members: result });
  } catch (err) {
    console.error('GET /api/members error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load family members' });
  }
});

router.post('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { fields, data } = validateMemberInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    if (data.relationship === 'Self') {
      const existingSelf = await FamilyMember.findOne({ familyId, relationship: 'Self' }).lean();
      if (existingSelf) {
        return sendError(res, 409, 'DUPLICATE', {
          fields: { relationship: 'Only one family member can be Self' },
        });
      }
    }

    const member = await FamilyMember.create({ familyId, ...data });
    return res.status(201).json({ member: serializeMember(member) });
  } catch (err) {
    console.error('POST /api/members error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to save family member' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Family member not found' });
    }

    const member = await FamilyMember.findOne({ _id: id, familyId });
    if (!member) {
      return sendError(res, 404, 'NOT_FOUND', { message: 'Family member not found' });
    }

    const { fields, data } = validateMemberInput(req.body);
    if (Object.keys(fields).length > 0) {
      return sendError(res, 400, 'VALIDATION', { fields });
    }

    if (data.relationship === 'Self') {
      const existingSelf = await FamilyMember.findOne({
        familyId,
        relationship: 'Self',
        _id: { $ne: member._id },
      }).lean();
      if (existingSelf) {
        return sendError(res, 409, 'DUPLICATE', {
          fields: { relationship: 'Only one family member can be Self' },
        });
      }
    }

    Object.assign(member, data);
    await member.save();
    return res.json({ member: serializeMember(member) });
  } catch (err) {
    console.error('PUT /api/members/:id error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to update family member' });
  }
});

export default router;
