const express = require('express');
const Joi = require('joi');
const c = require('../controllers/conferenceListController');
const { requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');

const router = express.Router();
const itemSchema = Joi.object({
    decision: Joi.string().valid('Pendente', 'Vinculado', 'Novo', 'Ignorado').required(),
    productId: Joi.string().hex().length(24).allow('', null).optional(),
    confirmedQuantity: Joi.number().min(0).allow(null).optional(),
    userNote: Joi.string().allow('').max(300).optional(),
});
router.get('/', requirePermission(PERMISSIONS.INVENTORY_COUNT), c.list);
router.post('/import', requirePermission(PERMISSIONS.INVENTORY_COUNT), c.importar);
router.get('/:id', requirePermission(PERMISSIONS.INVENTORY_COUNT), c.getById);
router.patch('/:id/items/:ref', requirePermission(PERMISSIONS.INVENTORY_COUNT), validate(itemSchema), c.setItem);

module.exports = router;
