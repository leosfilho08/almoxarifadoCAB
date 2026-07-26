const express = require('express');
const router = express.Router();
const patrimonyMovementController = require('../controllers/patrimonyMovementController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { patrimonyMovementCreateSchema, patrimonyMovementStatusSchema } = require('../validators/patrimonyMovementValidator');

router.use(authenticateToken);

router.get('/', patrimonyMovementController.getAll);
router.get('/:id', patrimonyMovementController.getById);

router.post('/', validate(patrimonyMovementCreateSchema), patrimonyMovementController.create); // Qualquer um pode solicitar
router.put('/:id', authenticateAdmin, validate(patrimonyMovementStatusSchema), patrimonyMovementController.update); // Apenas admin autoriza
router.delete('/:id', authenticateAdmin, patrimonyMovementController.remove);

module.exports = router;
