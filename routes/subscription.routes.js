const express = require('express');
const { getMySubscription } = require('../controllers/subscription.controller');
const { protect, tenantAdminOnly } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/me', protect, tenantAdminOnly, getMySubscription);

module.exports = router;
