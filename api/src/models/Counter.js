import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    collection: 'counters',
  }
);

counterSchema.index({ familyId: 1 }, { unique: true });

export const Counter = mongoose.model('Counter', counterSchema);
