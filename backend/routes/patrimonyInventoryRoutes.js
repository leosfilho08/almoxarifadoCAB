const express = require('express');
const router = express.Router();
const c = require('../controllers/patrimonyInventoryController');
const { requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

// Conferência física de salas: quem gerencia o patrimônio
router.use(requirePermission(PERMISSIONS.PATRIMONY_WRITE));
router.get('/', c.list);
router.post('/', c.create);
router.get('/:id', c.get);
router.post('/:id/scan', c.scan);
router.post('/:id/mark', c.mark);
router.post('/:id/unknown/remove', c.removeUnknown);
router.post('/:id/finish', c.finish);
router.post('/:id/cancel', c.cancel);

module.exports = router;
