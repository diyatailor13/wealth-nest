import mongoose from 'mongoose';

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const COMPANY_TYPES = [
  'Private Limited',
  'OPC Private Limited',
  'LLP',
  'Partnership',
  'Other',
];
export const COMPANY_STATUSES = ['Active', 'Inactive'];
export const COMPANY_ROLES = ['Director', 'Shareholder', 'Partner', 'Other'];

const companyMemberSchema = new mongoose.Schema(
  {
    memberId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FamilyMember',
      required: true,
    },
    role: {
      type: String,
      required: true,
      enum: COMPANY_ROLES,
    },
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: COMPANY_TYPES,
    },
    pan: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [panRegex, 'PAN must match AAAAA9999A'],
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: COMPANY_STATUSES,
      default: 'Active',
    },
    members: {
      type: [companyMemberSchema],
      required: true,
      validate: [
        {
          validator: (arr) => Array.isArray(arr) && arr.length >= 1,
          message: 'At least one linked member is required',
        },
        {
          validator: (arr) => {
            const ids = arr.map((m) => String(m.memberId));
            return new Set(ids).size === ids.length;
          },
          message: 'A member cannot be linked twice to the same company',
        },
      ],
    },
  },
  {
    collection: 'companies',
    timestamps: true,
  }
);

companySchema.index({ familyId: 1, name: 1 }, { unique: true });

export const Company = mongoose.model('Company', companySchema);
