const express = require('express');
const router = express.Router();
const c = require('../controllers/patrimonyMaintenanceController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);
router.get('/mine', c.mine);
router.get('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), c.list);
router.post('/', c.create);                                                         // o controlador confere o setor do bem
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), c.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), c.remove);

module.exports = router;
