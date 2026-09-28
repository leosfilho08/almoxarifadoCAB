const express = require('express');
const router = express.Router();
const patrimonyMovementController = require('../controllers/patrimonyMovementController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);

router.get('/', patrimonyMovementController.getAll);
router.get('/:id', patrimonyMovementController.getById);

router.post('/', patrimonyMovementController.create); // Qualquer um pode solicitar
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.update); // Apenas admin autoriza
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.remove);

module.exports = router;
