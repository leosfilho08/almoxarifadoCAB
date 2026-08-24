const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createOrderSchema, updateOrderItemsSchema, updateOrderStatusSchema, updateOrderEffectiveDateSchema } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticateToken); // Todos os endpoints de pedido requerem autenticação

router.route('/')
    .get(orderController.getAll)
    .post(validate(createOrderSchema), orderController.create);

router.get('/:id', orderController.getById);
router.delete('/:id', authenticateAdmin, orderController.remove); // Apenas admin pode deletar pedidos

// PATCH para atualizar status (apenas admin)
router.patch('/:id/status', authenticateAdmin, validate(updateOrderStatusSchema), orderController.updateStatus);

// PATCH para corrigir a data de referência de um pedido já autorizado (apenas admin)
router.patch('/:id/effective-date', authenticateAdmin, validate(updateOrderEffectiveDateSchema), orderController.updateEffectiveDate);

// PUT para atualizar itens (apenas pedidos pendentes)
router.put('/:id/items', validate(updateOrderItemsSchema), orderController.updateItems);

module.exports = router;