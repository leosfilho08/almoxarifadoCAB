const express = require('express');
const orderReturnController = require('../controllers/orderReturnController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createOrderReturnSchema } = require('../validators/orderReturnValidator');

const router = express.Router();

router.use(authenticateToken);

router.route('/')
    .get(orderReturnController.getAll)
    .post(authenticateAdmin, validate(createOrderReturnSchema), orderReturnController.create);

router.get('/:id', orderReturnController.getById);

module.exports = router;
