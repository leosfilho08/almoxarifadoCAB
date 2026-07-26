const express = require('express');
const router = express.Router();
const patrimonyResponsibleController = require('../controllers/patrimonyResponsibleController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', patrimonyResponsibleController.getAll);
router.get('/:id', patrimonyResponsibleController.getById);

router.post('/', authenticateAdmin, patrimonyResponsibleController.create);
router.put('/:id', authenticateAdmin, patrimonyResponsibleController.update);
router.delete('/:id', authenticateAdmin, patrimonyResponsibleController.remove);

module.exports = router;
