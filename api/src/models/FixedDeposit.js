import mongoose from 'mongoose';
import Decimal from 'decimal.js';

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;

export const OWNERSHIP_TYPES = ['Individual', 'Joint', 'Company'];
export const INTEREST_TYPES = ['Cumulative', 'Non-cumulative'];
export const FD_STATUSES = ['Active', 'Matured', 'Closed'];

const holderSchema = new mongoose.Schema(
  {
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FamilyMember',
      required: true,
    },
    order: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const nomineeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    relationship: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const decimalField = (validator, message) => ({
  type: mongoose.Schema.Types.Decimal128,
  required: true,
  validate: {
    validator: (v) => {
      if (v == null) return false;
      try {
        return validator(new Decimal(v.toString()));
      } catch {
        return false;
      }
    },
    message,
  },
});

const fixedDepositSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    seqNo: {
      type: Number,
      required: true,
      min: 1,
    },
    ownershipType: {
      type: String,
      required: true,
      enum: OWNERSHIP_TYPES,
    },
    holders: {
      type: [holderSchema],
      default: [],
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    bank: {
      type: String,
      required: true,
      trim: true,
    },
    fdNumber: {
      type: String,
      required: true,
      trim: true,
    },
    amount: decimalField((d) => d.gt(0), 'Amount must be greater than 0'),
    bookingDate: {
      type: String,
      required: true,
      match: [dateStringRegex, 'Booking date must be YYYY-MM-DD'],
    },
    tenureYears: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Tenure years must be a whole number',
      },
    },
    tenureMonths: {
      type: Number,
      required: true,
      min: 0,
      max: 11,
      validate: {
        validator: Number.isInteger,
        message: 'Tenure months must be a whole number between 0 and 11',
      },
    },
    interestRate: decimalField(
      (d) => d.gte('0.01') && d.lte('20.00') && d.decimalPlaces() <= 2,
      'Interest rate must be between 0.01 and 20.00 with at most 2 decimals'
    ),
    interestType: {
      type: String,
      required: true,
      enum: INTEREST_TYPES,
    },
    maturityDate: {
      type: String,
      required: true,
      match: [dateStringRegex, 'Maturity date must be YYYY-MM-DD'],
    },
    expectedInterest: decimalField((d) => d.gte(0), 'Expected interest cannot be negative'),
    maturityValue: decimalField((d) => d.gt(0), 'Maturity value must be greater than 0'),
    status: {
      type: String,
      required: true,
      enum: FD_STATUSES,
      default: 'Active',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    nominee: {
      type: nomineeSchema,
      default: null,
    },
  },
  {
    collection: 'fixedDeposits',
    timestamps: true,
  }
);

fixedDepositSchema.pre('validate', function (next) {
  if (this.tenureYears * 12 + this.tenureMonths < 1) {
    this.invalidate('tenureMonths', 'Total tenure must be at least 1 month');
  }

  const holders = Array.isArray(this.holders) ? this.holders : [];
  const holderIds = holders.map((h) => String(h.memberId));
  const uniqueHolderCount = new Set(holderIds).size;

  if (this.ownershipType === 'Individual') {
    if (holders.length !== 1) {
      this.invalidate('holders', 'Individual FD must have exactly 1 holder');
    }
    if (this.companyId) {
      this.invalidate('companyId', 'Individual FD cannot have a company');
    }
  } else if (this.ownershipType === 'Joint') {
    if (holders.length < 2) {
      this.invalidate('holders', 'Joint FD must have at least 2 holders');
    } else if (uniqueHolderCount !== holders.length) {
      this.invalidate('holders', 'Joint FD holders must be distinct');
    }
    if (this.companyId) {
      this.invalidate('companyId', 'Joint FD cannot have a company');
    }
  } else if (this.ownershipType === 'Company') {
    if (!this.companyId) {
      this.invalidate('companyId', 'Company FD must specify a company');
    }
    if (holders.length > 0) {
      this.invalidate('holders', 'Company FD cannot have individual holders');
    }
    if (this.nominee) {
      this.invalidate('nominee', 'Company FD cannot have a nominee');
    }
  }

  next();
});

fixedDepositSchema.index({ familyId: 1, bank: 1, fdNumber: 1 }, { unique: true });
fixedDepositSchema.index({ familyId: 1, seqNo: 1 }, { unique: true });

export const FixedDeposit = mongoose.model('FixedDeposit', fixedDepositSchema);
