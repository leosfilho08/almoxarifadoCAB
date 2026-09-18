const express = require('express');
const router = express.Router();
const patrimonyMovementController = require('../controllers/patrimonyMovementController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', patrimonyMovementController.getAll);
router.get('/:id', patrimonyMovementController.getById);

router.post('/', patrimonyMovementController.create); // Qualquer um pode solicitar
router.put('/:id', authenticateAdmin, patrimonyMovementController.update); // Apenas admin autoriza
router.delete('/:id', authenticateAdmin, patrimonyMovementController.remove);

module.exports = router;
