const express = require('express');
const router = express.Router();
const patrimonyLocationController = require('../controllers/patrimonyLocationController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');

router.use(authenticateToken);

router.get('/', patrimonyLocationController.getAll);
router.get('/:id', patrimonyLocationController.getById);
router.post('/', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyLocationController.create);
router.put('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyLocationController.update);
router.delete('/:id', requirePermission(PERMISSIONS.PATRIMONY_WRITE), patrimonyLocationController.remove);

module.exports = router;
