import mongoose from 'mongoose';

const loginAttemptSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    ip: {
      type: String,
      required: true,
      trim: true,
    },
    failedCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    windowStartedAt: {
      type: Date,
      default: null,
    },
    blockedUntil: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'loginAttempts',
    timestamps: true,
  }
);

loginAttemptSchema.index({ email: 1, ip: 1 }, { unique: true });

export const LoginAttempt = mongoose.model('LoginAttempt', loginAttemptSchema);
