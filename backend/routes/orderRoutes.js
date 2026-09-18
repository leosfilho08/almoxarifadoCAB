const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createOrderSchema, updateOrderItemsSchema, addOrderItemsSchema, updateOrderStatusSchema } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticateToken); // Todos os endpoints de pedido requerem autenticação

router.route('/')
    .get(orderController.getAll)
    .post(validate(createOrderSchema), orderController.create);

router.get('/:id', orderController.getById);
router.delete('/:id', authenticateAdmin, orderController.remove); // Apenas admin pode excluir

// Autorizar / negar (apenas admin)
router.patch('/:id/status', authenticateAdmin, validate(updateOrderStatusSchema), orderController.updateStatus);

// Itens de pedidos PENDENTES — admin ou o próprio operador que criou o pedido
router.put('/:id/items', validate(updateOrderItemsSchema), orderController.updateItems);
router.post('/:id/items', validate(addOrderItemsSchema), orderController.addItems);

module.exports = router;
