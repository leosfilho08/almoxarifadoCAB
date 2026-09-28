const express = require('express');
const router = express.Router();
const patrimonySectorController = require('../controllers/patrimonySectorController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);

router.get('/', patrimonySectorController.getAll);
router.get('/:id', patrimonySectorController.getById);

router.post('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonySectorController.create);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonySectorController.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonySectorController.remove);

module.exports = router;
