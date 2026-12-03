const { Staff } = require('../models/Staff');
const { getCurrentSubscription } = require('../services/subscription.service');

const getMySubscription = async (req, res) => {
  try {
    const [subscription, staffCount] = await Promise.all([
      getCurrentSubscription(req.user.id),
      Staff.countDocuments({ ownerAdminId: req.user.id })
    ]);

    if (!subscription) {
      return res.status(200).json({
        success: true,
        message: 'No active subscription',
        data: null
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...subscription,
        staffUsage: {
          current: staffCount,
          limit: subscription.planSnapshot.limits.maxStaff,
          remaining: Math.max(
            0,
            subscription.planSnapshot.limits.maxStaff - staffCount
          )
        }
      }
    });
  } catch (error) {
    console.error('getMySubscription error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve subscription'
    });
  }
};

module.exports = { getMySubscription };
