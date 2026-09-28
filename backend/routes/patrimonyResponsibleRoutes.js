const express = require('express');
const router = express.Router();
const patrimonyResponsibleController = require('../controllers/patrimonyResponsibleController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);

router.get('/', patrimonyResponsibleController.getAll);
router.get('/:id', patrimonyResponsibleController.getById);
router.post('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyResponsibleController.create);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyResponsibleController.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyResponsibleController.remove);

module.exports = router;
