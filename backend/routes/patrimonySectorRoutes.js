const express = require('express');
const router = express.Router();
const patrimonySectorController = require('../controllers/patrimonySectorController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { patrimonySectorSchema } = require('../validators/patrimonySectorValidator');

router.use(authenticateToken);

router.get('/', patrimonySectorController.getAll);
router.get('/:id', patrimonySectorController.getById);

router.post('/', authenticateAdmin, validate(patrimonySectorSchema), patrimonySectorController.create);
router.put('/:id', authenticateAdmin, validate(patrimonySectorSchema), patrimonySectorController.update);
router.delete('/:id', authenticateAdmin, patrimonySectorController.remove);

module.exports = router;
