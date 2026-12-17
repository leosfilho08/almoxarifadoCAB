const express = require('express');
const Joi = require('joi');
const c = require('../controllers/purchaseOrderController');
const { requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');

const objectId = () => Joi.string().hex().length(24);
const pedidoSchema = Joi.object({
    supplierId: objectId().required(),
    items: Joi.array().items(Joi.object({
        productId: objectId().required(),
        quantity: Joi.number().positive().required(),
        price: Joi.number().min(0).default(0),
    })).min(1).required(),
    notes: Joi.string().allow('').optional(),
    expectedDate: Joi.date().allow(null, '').optional(),
});

const router = express.Router();
router.use(requirePermission(PERMISSIONS.ENTRY_WRITE));   // quem lança notas cuida das compras

router.route('/').get(c.getAll).post(validate(pedidoSchema), c.create);
router.route('/:id').get(c.getById).put(validate(pedidoSchema), c.update).delete(c.remove);
router.patch('/:id/status', validate(Joi.object({ status: Joi.string().valid('Rascunho', 'Enviado', 'Cancelado').required() })), c.setStatus);
router.get('/:id/comparison', c.comparison);
router.post('/:id/reconcile', validate(Joi.object({ entryId: objectId().required() })), c.reconcile);
router.delete('/:id/reconcile/:entryId', c.unreconcile);

module.exports = router;
