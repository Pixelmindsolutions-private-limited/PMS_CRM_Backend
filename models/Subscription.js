const mongoose = require('mongoose');

const subscriptionPlanSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: '' },
    durationUnit: { type: String, enum: ['month', 'year'], required: true },
    durationCount: { type: Number, required: true, min: 1 },
    priceAmountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    features: { type: [String], default: [] },
    limits: {
      maxStaff: { type: Number, required: true, min: 1 },
      chatHistoryDays: { type: Number, required: true, min: 0 }
    }
  },
  { _id: false }
);

const subscriptionSchema = new mongoose.Schema(
  {
    ownerAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: true
    },
    planSnapshot: {
      type: subscriptionPlanSnapshotSchema,
      required: true
    },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['active', 'expired', 'cancelled'],
      default: 'active',
      required: true
    },
    assignmentSource: {
      type: String,
      enum: ['manual', 'gateway'],
      required: true
    },
    paymentStatus: {
      type: String,
      enum: ['not_required', 'pending', 'paid', 'failed', 'refunded'],
      required: true
    },
    staffCreationLockVersion: {
      type: Number,
      default: 0,
      select: false
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    }
  },
  { timestamps: true }
);

subscriptionSchema.index({ ownerAdminId: 1, createdAt: -1 });
subscriptionSchema.index(
  { ownerAdminId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'active' }
  }
);

const Subscription =
  mongoose.models.Subscription ||
  mongoose.model('Subscription', subscriptionSchema);

module.exports = Subscription;
