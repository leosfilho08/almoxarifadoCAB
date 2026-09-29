const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(requirePermission(PERMISSIONS.REPORT_READ));

router.get('/stock-movement', reportController.stockMovement);
router.get('/summary', reportController.summary);
router.get('/adjustments', reportController.adjustments);

module.exports = router;
