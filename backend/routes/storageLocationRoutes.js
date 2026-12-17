const express = require('express');
const router = express.Router();
const c = require('../controllers/storageLocationController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);
router.get('/', c.list);
router.get('/:id', c.get);
router.post('/', requirePermission(PERMISSIONS.PRODUCT_WRITE), c.create);
router.put('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), c.update);
router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), c.remove);

module.exports = router;
