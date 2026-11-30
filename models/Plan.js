const mongoose = require('mongoose');

const integerValidator = {
  validator: Number.isInteger,
  message: '{PATH} must be an integer'
};

const planLimitsSchema = new mongoose.Schema(
  {
    maxStaff: {
      type: Number,
      required: true,
      min: 1,
      validate: integerValidator
    },
    chatHistoryDays: {
      type: Number,
      required: true,
      min: 0,
      validate: integerValidator
    }
  },
  { _id: false }
);

const planSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 100
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500
    },
    durationUnit: {
      type: String,
      required: true,
      enum: ['month', 'year']
    },
    durationCount: {
      type: Number,
      required: true,
      min: 1,
      validate: integerValidator
    },
    priceAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: integerValidator
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
      match: /^[A-Z]{3}$/
    },
    features: {
      type: [{ type: String, trim: true }],
      default: []
    },
    limits: {
      type: planLimitsSchema,
      required: true
    },
    isActive: {
      type: Boolean,
      default: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    }
  },
  { timestamps: true }
);

const Plan = mongoose.models.Plan || mongoose.model('Plan', planSchema);

module.exports = Plan;
