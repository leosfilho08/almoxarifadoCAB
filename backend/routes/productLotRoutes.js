const express = require('express');
const ctrl = require('../controllers/productLotController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();
router.use(authenticateToken);

router.get('/', ctrl.list);
router.post('/', requirePermission(PERMISSIONS.ENTRY_WRITE), ctrl.create);
router.post('/:id/close', requirePermission(PERMISSIONS.ENTRY_WRITE), ctrl.close);

module.exports = router;
