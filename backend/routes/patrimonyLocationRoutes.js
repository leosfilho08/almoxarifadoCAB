const express = require('express');
const router = express.Router();
const patrimonyLocationController = require('../controllers/patrimonyLocationController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', patrimonyLocationController.getAll);
router.get('/:id', patrimonyLocationController.getById);

router.post('/', authenticateAdmin, patrimonyLocationController.create);
router.put('/:id', authenticateAdmin, patrimonyLocationController.update);
router.delete('/:id', authenticateAdmin, patrimonyLocationController.remove);

module.exports = router;
