import mongoose from 'mongoose';

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;
const phoneRegex = /^[6-9]\d{9}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const RELATIONSHIPS = ['Self', 'Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'];
export const MEMBER_STATUSES = ['Active', 'Inactive'];

const familyMemberSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    relationship: {
      type: String,
      required: true,
      enum: RELATIONSHIPS,
    },
    dob: {
      type: String,
      required: true,
      match: [dateStringRegex, 'Date of birth must be YYYY-MM-DD'],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (v) => v === '' || v == null || phoneRegex.test(v),
        message: 'Phone must be 10 digits starting with 6-9',
      },
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
      validate: {
        validator: (v) => v === '' || v == null || emailRegex.test(v),
        message: 'Invalid email format',
      },
    },
    status: {
      type: String,
      required: true,
      enum: MEMBER_STATUSES,
      default: 'Active',
    },
  },
  {
    collection: 'familyMembers',
    timestamps: true,
  }
);

export const FamilyMember = mongoose.model('FamilyMember', familyMemberSchema);
