const express = require('express');
const router = express.Router();
const patrimonySectorController = require('../controllers/patrimonySectorController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', patrimonySectorController.getAll);
router.get('/:id', patrimonySectorController.getById);

router.post('/', authenticateAdmin, patrimonySectorController.create);
router.put('/:id', authenticateAdmin, patrimonySectorController.update);
router.delete('/:id', authenticateAdmin, patrimonySectorController.remove);

module.exports = router;
