const express = require('express');
const Joi = require('joi');
const settingsController = require('../controllers/settingsController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');

const settingsSchema = Joi.object({
    lowStockDefault: Joi.number().integer().min(0).max(1000000).optional(),
}).min(1);

const router = express.Router();

router.get('/', authenticateToken, settingsController.get);
// Quem cuida do estoque define o limite padrão de "estoque baixo"
router.put('/', requirePermission(PERMISSIONS.PRODUCT_WRITE), validate(settingsSchema), settingsController.update);

module.exports = router;
