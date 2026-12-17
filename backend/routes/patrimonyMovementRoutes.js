const express = require('express');
const router = express.Router();
const patrimonyMovementController = require('../controllers/patrimonyMovementController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);

router.get('/mine', patrimonyMovementController.mine);                       // meus pedidos e os dos meus setores
router.get('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.getAll);
router.get('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.getById);

// Qualquer usuário pede; o controlador confere se o bem é de um setor dele
router.post('/', patrimonyMovementController.request);
router.post('/:id/cancel', patrimonyMovementController.cancelOwn);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.update); // gestão decide
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyMovementController.remove);

module.exports = router;
