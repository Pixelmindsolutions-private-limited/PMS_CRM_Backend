// routes/adminAuthRoutes.js
const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  createAdmin,
  sendLoginOTP,
  verifyOTPAndLogin,
  loginWithPassword,
  resendOTP,
  forgotPassword,
  resetPassword,
  changePassword,
  getAdminProfile,
  getAllAdmins,
  updateAdmin,
  deleteAdmin
} = require('../controllers/create-admin');
const { protect, adminOnly, superAdminOnly } = require('../middleware/auth.middleware');

const router = express.Router();

const passwordLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.'
  }
});

const passwordRecoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many password recovery attempts. Please try again later.'
  }
});

// ==================== PUBLIC ROUTES ====================
router.post('/create', createAdmin);
router.post('/send-otp', sendLoginOTP);
router.post('/verify-otp', verifyOTPAndLogin);
router.post('/login', passwordLoginLimiter, loginWithPassword);
router.post('/resend-otp', resendOTP);
router.post('/forgot-password', passwordRecoveryLimiter, forgotPassword);
router.post('/reset-password', passwordRecoveryLimiter, resetPassword);

// ==================== PROTECTED ROUTES ====================
router.get('/profile/:adminId', protect, superAdminOnly, getAdminProfile);
router.get('/all', protect, superAdminOnly, getAllAdmins);
router.put('/update/:adminId', protect, superAdminOnly, updateAdmin);
router.put('/change-password/:adminId', protect, adminOnly, changePassword);
router.delete('/delete/:adminId', protect, superAdminOnly, deleteAdmin);

module.exports = router;