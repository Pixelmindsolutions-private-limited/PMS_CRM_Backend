const Admin = require('../models/Admin');
const Plan = require('../models/Plan');
const Subscription = require('../models/Subscription');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const addPlanDuration = (startDate, durationUnit, durationCount) => {
  const result = new Date(startDate);
  const dayOfMonth = result.getUTCDate();
  result.setUTCDate(1);

  if (durationUnit === 'month') {
    result.setUTCMonth(result.getUTCMonth() + durationCount);
  } else {
    result.setUTCFullYear(result.getUTCFullYear() + durationCount);
  }

  const lastDayOfMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth));
  return result;
};

const manuallyAssignPlan = async (req, res) => {
  try {
    const { adminId, planId } = req.body || {};
    if (
      !mongoose.Types.ObjectId.isValid(adminId) ||
      !mongoose.Types.ObjectId.isValid(planId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid adminId and planId are required'
      });
    }

    const [admin, plan] = await Promise.all([
      Admin.findOne({ _id: adminId, role: 'admin' }).select('_id name email'),
      Plan.findOne({ _id: planId, isActive: true }).lean()
    ]);

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Organization admin not found'
      });
    }
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Active plan not found'
      });
    }

    const now = new Date();
    await Subscription.updateMany(
      { ownerAdminId: admin._id, status: 'active', expiresAt: { $lte: now } },
      { $set: { status: 'expired' } }
    );

    const existingSubscription = await Subscription.exists({
      ownerAdminId: admin._id,
      status: 'active'
    });
    if (existingSubscription) {
      return res.status(409).json({
        success: false,
        message:
          'This organization already has an active subscription. It must expire or be cancelled before another plan is assigned.'
      });
    }

    const expiresAt = addPlanDuration(
      now,
      plan.durationUnit,
      plan.durationCount
    );
    const subscription = await Subscription.create({
      ownerAdminId: admin._id,
      planId: plan._id,
      planSnapshot: {
        name: plan.name,
        description: plan.description,
        durationUnit: plan.durationUnit,
        durationCount: plan.durationCount,
        priceAmountMinor: plan.priceAmountMinor,
        currency: plan.currency,
        features: plan.features,
        limits: plan.limits
      },
      startsAt: now,
      expiresAt,
      status: 'active',
      assignmentSource: 'manual',
      paymentStatus: 'not_required',
      assignedBy: req.user.id
    });

    return res.status(201).json({
      success: true,
      message: 'Plan assigned to organization successfully',
      data: {
        subscription,
        organization: {
          id: admin._id,
          name: admin.name,
          email: admin.email
        }
      }
    });
  } catch (error) {
    console.error('manuallyAssignPlan error:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This organization already has an active subscription'
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Unable to assign plan to organization'
    });
  }
};

const isValidFeatures = (features) =>
  Array.isArray(features) &&
  features.length > 0 &&
  features.every(
    (feature) =>
      typeof feature === 'string' &&
      /^[a-z][a-z0-9_]*$/.test(feature.trim())
  ) &&
  new Set(features.map((feature) => feature.trim())).size === features.length;

const isValidLimits = (limits) =>
  limits &&
  Number.isInteger(limits.maxStaff) &&
  limits.maxStaff >= 1 &&
  Number.isInteger(limits.chatHistoryDays) &&
  limits.chatHistoryDays >= 0;

const createPlan = async (req, res) => {
  try {
    const {
      name,
      description = '',
      durationUnit,
      durationCount,
      priceAmountMinor,
      currency = 'INR',
      features,
      limits,
      isActive = true
    } = req.body;

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Plan name is required and must be at most 100 characters'
      });
    }
    if (typeof description !== 'string' || description.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Description must be a string of at most 500 characters'
      });
    }
    if (!['month', 'year'].includes(durationUnit)) {
      return res.status(400).json({
        success: false,
        message: 'durationUnit must be month or year'
      });
    }
    if (!Number.isInteger(durationCount) || durationCount < 1) {
      return res.status(400).json({
        success: false,
        message: 'durationCount must be a positive integer'
      });
    }
    if (!Number.isSafeInteger(priceAmountMinor) || priceAmountMinor < 0) {
      return res.status(400).json({
        success: false,
        message: 'priceAmountMinor must be a non-negative integer'
      });
    }
    if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency)) {
      return res.status(400).json({
        success: false,
        message: 'currency must be a three-letter currency code'
      });
    }
    if (!isValidFeatures(features)) {
      return res.status(400).json({
        success: false,
        message: 'features must be a non-empty array of unique snake_case keys'
      });
    }
    if (!isValidLimits(limits)) {
      return res.status(400).json({
        success: false,
        message: 'limits must include maxStaff >= 1 and chatHistoryDays >= 0'
      });
    }
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'isActive must be a boolean'
      });
    }

    const plan = await Plan.create({
      name: name.trim(),
      description: description.trim(),
      durationUnit,
      durationCount,
      priceAmountMinor,
      currency: currency.toUpperCase(),
      features: [...new Set(features.map((feature) => feature.trim()))],
      limits,
      isActive,
      createdBy: req.user.id
    });

    return res.status(201).json({
      success: true,
      message: 'Plan created successfully',
      data: plan
    });
  } catch (error) {
    console.error('createPlan error:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A plan with this name already exists'
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Unable to create plan'
    });
  }
};

const getPlans = async (req, res) => {
  try {
    const plans = await Plan.find()
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: plans.length,
      data: plans
    });
  } catch (error) {
    console.error('getPlans error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve plans'
    });
  }
};

const getPlanById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.planId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      });
    }

    const plan = await Plan.findById(req.params.planId)
      .populate('createdBy', 'name email')
      .lean();
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    return res.status(200).json({ success: true, data: plan });
  } catch (error) {
    console.error('getPlanById error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve plan'
    });
  }
};

const updatePlan = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.planId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      });
    }

    const updates = req.body;
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return res.status(400).json({
        success: false,
        message: 'A plan update object is required'
      });
    }

    const allowedFields = new Set([
      'name',
      'description',
      'durationUnit',
      'durationCount',
      'priceAmountMinor',
      'currency',
      'features',
      'limits',
      'isActive'
    ]);
    const unknownFields = Object.keys(updates).filter(
      (field) => !allowedFields.has(field)
    );
    if (unknownFields.length) {
      return res.status(400).json({
        success: false,
        message: `Unsupported plan fields: ${unknownFields.join(', ')}`
      });
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one plan field must be provided'
      });
    }

    const plan = await Plan.findById(req.params.planId);
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    if (
      Object.prototype.hasOwnProperty.call(updates, 'name') &&
      (typeof updates.name !== 'string' ||
        !updates.name.trim() ||
        updates.name.trim().length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Plan name is required and must be at most 100 characters'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'description') &&
      (typeof updates.description !== 'string' || updates.description.length > 500)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Description must be a string of at most 500 characters'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'durationUnit') &&
      !['month', 'year'].includes(updates.durationUnit)
    ) {
      return res.status(400).json({
        success: false,
        message: 'durationUnit must be month or year'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'durationCount') &&
      (!Number.isInteger(updates.durationCount) || updates.durationCount < 1)
    ) {
      return res.status(400).json({
        success: false,
        message: 'durationCount must be a positive integer'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'priceAmountMinor') &&
      (!Number.isSafeInteger(updates.priceAmountMinor) ||
        updates.priceAmountMinor < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'priceAmountMinor must be a non-negative integer'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'currency') &&
      (typeof updates.currency !== 'string' ||
        !/^[A-Za-z]{3}$/.test(updates.currency))
    ) {
      return res.status(400).json({
        success: false,
        message: 'currency must be a three-letter currency code'
      });
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'features') &&
      !isValidFeatures(updates.features)
    ) {
      return res.status(400).json({
        success: false,
        message: 'features must be a non-empty array of unique snake_case keys'
      });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'limits')) {
      if (
        !updates.limits ||
        typeof updates.limits !== 'object' ||
        Array.isArray(updates.limits)
      ) {
        return res.status(400).json({
          success: false,
          message: 'limits must be an object'
        });
      }
      const unknownLimitFields = Object.keys(updates.limits).filter(
        (field) => !['maxStaff', 'chatHistoryDays'].includes(field)
      );
      if (unknownLimitFields.length) {
        return res.status(400).json({
          success: false,
          message: `Unsupported limit fields: ${unknownLimitFields.join(', ')}`
        });
      }
      const mergedLimits = {
        ...plan.limits.toObject(),
        ...updates.limits
      };
      if (!isValidLimits(mergedLimits)) {
        return res.status(400).json({
          success: false,
          message: 'limits must include maxStaff >= 1 and chatHistoryDays >= 0'
        });
      }
      updates.limits = mergedLimits;
    }
    if (
      Object.prototype.hasOwnProperty.call(updates, 'isActive') &&
      typeof updates.isActive !== 'boolean'
    ) {
      return res.status(400).json({
        success: false,
        message: 'isActive must be a boolean'
      });
    }

    if (updates.name !== undefined) updates.name = updates.name.trim();
    if (updates.description !== undefined) updates.description = updates.description.trim();
    if (updates.currency !== undefined) updates.currency = updates.currency.toUpperCase();
    if (updates.features !== undefined) {
      updates.features = [...new Set(updates.features.map((feature) => feature.trim()))];
    }

    plan.set(updates);
    await plan.save();

    return res.status(200).json({
      success: true,
      message: 'Plan updated successfully',
      data: plan
    });
  } catch (error) {
    console.error('updatePlan error:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A plan with this name already exists'
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Unable to update plan'
    });
  }
};

const deletePlan = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.planId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid plan ID'
      });
    }

    if (await Subscription.exists({ planId: req.params.planId })) {
      return res.status(409).json({
        success: false,
        message:
          'This plan has subscription history and cannot be deleted. Deactivate it instead.'
      });
    }

    const plan = await Plan.findByIdAndDelete(req.params.planId);
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Plan deleted successfully'
    });
  } catch (error) {
    console.error('deletePlan error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to delete plan'
    });
  }
};

const superAdminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('JWT_SECRET is not configured');
      return res.status(500).json({
        success: false,
        message: 'Authentication is not configured'
      });
    }

    const admin = await Admin.findOne({ email: email.trim().toLowerCase() });
    const validLogin =
      admin &&
      admin.role === 'super_admin' &&
      admin.isActive &&
      await admin.comparePassword(password);

    if (!validLogin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    admin.lastLogin = new Date();
    await admin.save();

    const token = jwt.sign(
      {
        id: admin._id.toString(),
        adminId: admin._id.toString(),
        email: admin.email,
        role: admin.role,
        type: 'admin'
      },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Super admin login successful',
      data: {
        adminId: admin._id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        token
      }
    });
  } catch (error) {
    console.error('superAdminLogin error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to log in'
    });
  }
};

const getSuperAdminProfile = async (req, res) => {
  try {
    const admin = await Admin.findOne({
      _id: req.user.id,
      role: 'super_admin',
      isActive: true
    }).select('email name role phone profileImage lastLogin createdAt updatedAt');

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Super admin not found'
      });
    }

    return res.status(200).json({
      success: true,
      data: admin
    });
  } catch (error) {
    console.error('getSuperAdminProfile error:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve super admin profile'
    });
  }
};

const superAdminLogout = (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully. Remove the access token from the client.'
  });
};

const createSuperAdmin = async (req, res) => {
  try {
    if (process.env.NODE_ENV !== 'development') {
      return res.status(403).json({
        success: false,
        message: 'Use the production CLI command to create the initial super admin'
      });
    }

    if (await Admin.exists({ role: 'super_admin' })) {
      return res.status(409).json({
        success: false,
        message: 'A super admin already exists'
      });
    }

    const { email, password, name } = req.body;
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    if (password.length < 12) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 12 characters long'
      });
    }

    const admin = await Admin.create({
      email: email.trim().toLowerCase(),
      password,
      name: typeof name === 'string' && name.trim() ? name.trim() : 'Super Admin',
      role: 'super_admin',
      isActive: true,
      isEmailVerified: true
    });

    return res.status(201).json({
      success: true,
      message: 'Super admin created successfully',
      data: {
        adminId: admin._id,
        email: admin.email,
        name: admin.name,
        role: admin.role
      }
    });
  } catch (error) {
    console.error('createSuperAdmin error:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An admin with this email already exists'
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Unable to create super admin'
    });
  }
};

module.exports = {
  createSuperAdmin,
  superAdminLogin,
  getSuperAdminProfile,
  superAdminLogout,
  createPlan,
  getPlans,
  getPlanById,
  updatePlan,
  deletePlan,
  manuallyAssignPlan
};
