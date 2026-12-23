const express = require('express');
const ctrl = require('../controllers/equipmentLoanController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(authenticateToken, requirePermission(PERMISSIONS.PATRIMONY_WRITE));

router.route('/').get(ctrl.list).post(ctrl.create);
router.post('/:id/return', ctrl.giveBack);
router.post('/:id/renew', ctrl.renew);

module.exports = router;
