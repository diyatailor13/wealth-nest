import express from 'express';
import Decimal from 'decimal.js';
import { FixedDeposit, FamilyMember, Company } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { sendError } from '../errors.js';
import { getTodayIST } from '../dates.js';

const router = express.Router();
router.use(requireAuth);

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function holderSummary(fd, memberMap, companyMap) {
  if (fd.ownershipType === 'Company') {
    const company = companyMap.get(String(fd.companyId));
    return company?.name || 'Unknown company';
  }
  const sorted = [...(fd.holders || [])].sort((a, b) => a.order - b.order);
  if (sorted.length === 0) return 'Unknown holder';
  const primaryName = memberMap.get(String(sorted[0].memberId))?.name || 'Unknown member';
  if (fd.ownershipType === 'Individual' || sorted.length === 1) {
    return primaryName;
  }
  const others = sorted
    .slice(1)
    .map((h) => memberMap.get(String(h.memberId))?.name || 'Unknown member')
    .join(', ');
  return `${primaryName} (primary), ${others}`;
}

router.get('/', async (req, res) => {
  try {
    const familyId = req.user.familyId;
    const [activeFds, members, companies] = await Promise.all([
      FixedDeposit.find({ familyId, status: 'Active' }).sort({ maturityDate: 1, seqNo: 1 }).lean(),
      FamilyMember.find({ familyId }).sort({ createdAt: 1 }).lean(),
      Company.find({ familyId }).sort({ createdAt: 1 }).lean(),
    ]);

    const memberMap = new Map(members.map((m) => [String(m._id), m]));
    const companyMap = new Map(companies.map((c) => [String(c._id), c]));

    let totalPrincipal = new Decimal(0);
    let totalInterest = new Decimal(0);
    let totalMaturity = new Decimal(0);

    const ownershipTotals = {
      Company: new Decimal(0),
      Joint: new Decimal(0),
      Individual: new Decimal(0),
    };

    const holderTotals = new Map();
    const nomineeNames = new Set();

    for (const fd of activeFds) {
      const amount = new Decimal(fd.amount.toString());
      const interest = new Decimal(fd.expectedInterest.toString());
      const maturity = new Decimal(fd.maturityValue.toString());

      totalPrincipal = totalPrincipal.plus(amount);
      totalInterest = totalInterest.plus(interest);
      totalMaturity = totalMaturity.plus(maturity);

      if (ownershipTotals[fd.ownershipType] !== undefined) {
        ownershipTotals[fd.ownershipType] = ownershipTotals[fd.ownershipType].plus(amount);
      }

      if (fd.nominee?.name) {
        nomineeNames.add(fd.nominee.name.trim().toLowerCase());
      }

      if (fd.ownershipType === 'Company' && fd.companyId) {
        const key = `company:${String(fd.companyId)}`;
        const prev = holderTotals.get(key) || {
          id: String(fd.companyId),
          name: companyMap.get(String(fd.companyId))?.name || 'Unknown company',
          type: 'Company',
          amount: new Decimal(0),
        };
        prev.amount = prev.amount.plus(amount);
        holderTotals.set(key, prev);
      } else if (fd.holders?.length > 0) {
        const sorted = [...fd.holders].sort((a, b) => a.order - b.order);
        const primaryId = String(sorted[0].memberId);
        const key = `member:${primaryId}`;
        const prev = holderTotals.get(key) || {
          id: primaryId,
          name: memberMap.get(primaryId)?.name || 'Unknown member',
          type: 'Member',
          amount: new Decimal(0),
        };
        prev.amount = prev.amount.plus(amount);
        holderTotals.set(key, prev);
      }
    }

    // Include family members with nothing counted (₹0)
    for (const m of members) {
      const id = String(m._id);
      const key = `member:${id}`;
      if (!holderTotals.has(key)) {
        holderTotals.set(key, {
          id,
          name: m.name,
          type: 'Member',
          amount: new Decimal(0),
          isNomineeOnly: nomineeNames.has(m.name.trim().toLowerCase()),
        });
      }
    }

    const byOwnership = ['Company', 'Joint', 'Individual'].map((type) => {
      const amt = ownershipTotals[type];
      const percent = totalPrincipal.gt(0)
        ? Number(amt.div(totalPrincipal).mul(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP))
        : 0;
      return {
        type,
        amount: amt.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
        percent,
      };
    });

    const byHolder = [...holderTotals.values()]
      .sort((a, b) => {
        if (!b.amount.equals(a.amount)) return b.amount.cmp(a.amount);
        return a.name.localeCompare(b.name);
      })
      .map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        amount: item.amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
        isNomineeOnly: Boolean(item.isNomineeOnly),
      }));

    const asOfDate = getTodayIST();
    const next30Limit = addDays(asOfDate, 30);
    const maturingInNext30Days = activeFds.filter(
      (fd) => fd.maturityDate >= asOfDate && fd.maturityDate <= next30Limit
    ).length;

    const upcomingMaturities = activeFds.slice(0, 5).map((fd) => ({
      id: String(fd._id),
      label: `FD-${fd.seqNo}`,
      maturityDate: fd.maturityDate,
      holder: holderSummary(fd, memberMap, companyMap),
      bank: fd.bank,
      maturityValue: fd.maturityValue.toString(),
    }));

    return res.json({
      asOfDate,
      activeCount: activeFds.length,
      totalPrincipal: totalPrincipal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      expectedInterest: totalInterest.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      maturityValue: totalMaturity.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      byOwnership,
      byHolder,
      upcomingMaturities,
      maturingInNext30Days,
    });
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    return sendError(res, 500, 'SERVER_ERROR', { message: 'Unable to load dashboard' });
  }
});

export default router;
