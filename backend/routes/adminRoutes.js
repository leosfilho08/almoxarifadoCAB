const express = require('express');
const { exportData, importData } = require('../controllers/adminController');
const { getSettings, updateSettings } = require('../controllers/notificationSettingsController');
const { getAuditLogs } = require('../controllers/auditLogController');
const { authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { importDataSchema } = require('../validators/adminValidator');
const { notificationSettingsSchema } = require('../validators/notificationSettingsValidator');

const router = express.Router();

router.use(authenticateAdmin);

router.get('/export', exportData);
router.post('/import', validate(importDataSchema), importData);

router.get('/notification-settings', getSettings);
router.put('/notification-settings', validate(notificationSettingsSchema), updateSettings);

router.get('/audit-logs', getAuditLogs);

module.exports = router;
