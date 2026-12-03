const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const { Staff } = require('../models/Staff');

const getCurrentSubscription = async (ownerAdminId, now = new Date()) => {
  await Subscription.updateMany(
    {
      ownerAdminId,
      status: 'active',
      expiresAt: { $lte: now }
    },
    { $set: { status: 'expired' } }
  );

  return Subscription.findOne({
    ownerAdminId,
    status: 'active',
    startsAt: { $lte: now },
    expiresAt: { $gt: now }
  })
    .sort({ expiresAt: -1 })
    .lean();
};

const createEntitlementError = (code, message, data) => {
  const error = new Error(message);
  error.code = code;
  error.data = data;
  return error;
};

const assertStaffCreationAllowed = async (ownerAdminId) => {
  const subscription = await getCurrentSubscription(ownerAdminId);
  if (!subscription) {
    throw createEntitlementError(
      'SUBSCRIPTION_REQUIRED',
      'An active subscription is required to create staff.'
    );
  }

  const currentStaff = await Staff.countDocuments({ ownerAdminId });
  const staffLimit = subscription.planSnapshot.limits.maxStaff;
  if (currentStaff >= staffLimit) {
    throw createEntitlementError(
      'STAFF_LIMIT_REACHED',
      `Your plan allows up to ${staffLimit} staff members.`,
      { currentStaff, staffLimit }
    );
  }
};

const saveStaffWithinPlanLimit = async (staff) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const subscription = await Subscription.findOne({
        ownerAdminId: staff.ownerAdminId,
        status: 'active',
        startsAt: { $lte: now },
        expiresAt: { $gt: now }
      }).session(session);

      if (!subscription) {
        throw createEntitlementError(
          'SUBSCRIPTION_REQUIRED',
          'An active subscription is required to create staff.'
        );
      }

      await Subscription.updateOne(
        { _id: subscription._id },
        { $inc: { staffCreationLockVersion: 1 } },
        { session }
      );

      const currentStaff = await Staff.countDocuments({
        ownerAdminId: staff.ownerAdminId
      }).session(session);
      const staffLimit = subscription.planSnapshot.limits.maxStaff;

      if (currentStaff >= staffLimit) {
        throw createEntitlementError(
          'STAFF_LIMIT_REACHED',
          `Your plan allows up to ${staffLimit} staff members.`,
          { currentStaff, staffLimit }
        );
      }

      await staff.save({ session });
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  getCurrentSubscription,
  assertStaffCreationAllowed,
  saveStaffWithinPlanLimit
};
