const express = require('express');
const ctrl = require('../controllers/serviceReportController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(authenticateToken, requirePermission(PERMISSIONS.PATRIMONY_WRITE));

router.route('/').get(ctrl.list).post(ctrl.create);
router.route('/:id').get(ctrl.get).put(ctrl.update);
router.post('/:id/cancel', ctrl.cancel);

module.exports = router;
