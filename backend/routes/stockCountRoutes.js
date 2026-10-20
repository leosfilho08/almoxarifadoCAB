const express = require('express');
const controller = require('../controllers/stockCountController');
const { requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

const router = express.Router();

router.get('/', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.list);
router.get('/:id', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.getById);
router.post('/', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.create);
router.get('/:id/changes', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.changes);
router.post('/:id/sync', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.sync);
router.patch('/:id/items', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.countItem);
router.post('/:id/cancel', requirePermission(PERMISSIONS.INVENTORY_COUNT), controller.cancel);
// Conciliação: quem conta não aplica o próprio ajuste
router.post('/:id/apply', requirePermission(PERMISSIONS.INVENTORY_APPLY), controller.apply);

module.exports = router;
