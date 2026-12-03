const express = require('express');
const rateLimit = require('express-rate-limit');
const {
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
} = require('../controllers/superadminControllers');
const { protect, superAdminOnly } = require('../middleware/auth.middleware');

const router = express.Router();

const superAdminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.'
  }
});

router.post('/bootstrap-superadmin', createSuperAdmin);
router.post('/superadmin/login', superAdminLoginLimiter, superAdminLogin);
router.get('/superadmin/profile', protect, superAdminOnly, getSuperAdminProfile);
router.post('/superadmin/logout', protect, superAdminOnly, superAdminLogout);
router.post('/superadmin/plans', protect, superAdminOnly, createPlan);  
router.get('/superadmin/plans', protect, superAdminOnly, getPlans);
router.get('/superadmin/plans/:planId', protect, superAdminOnly, getPlanById);
router.patch('/superadmin/plans/:planId', protect, superAdminOnly, updatePlan);
router.delete('/superadmin/plans/:planId', protect, superAdminOnly, deletePlan);
// Temporary endpoint until subscription checkout and payment verification are implemented.
router.post(
  '/superadmin/subscriptions/manual-assign',
  protect,
  superAdminOnly,
  manuallyAssignPlan
);

module.exports = router;
