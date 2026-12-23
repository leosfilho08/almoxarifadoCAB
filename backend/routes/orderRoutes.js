const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { createOrderSchema, updateOrderItemsSchema, addOrderItemsSchema, updateOrderStatusSchema, orderReturnSchema } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticateToken); // Todos os endpoints de pedido requerem autenticação

router.route('/')
    .get(orderController.getAll)
    .post(validate(createOrderSchema), orderController.create);

router.get('/:id', orderController.getById);
// Pedido não é apagado: é cancelado, e continua no histórico (quem pode é conferido no controller)
router.post('/:id/cancel', orderController.cancel);

// Autorizar / negar (apenas admin)
router.patch('/:id/status', requirePermission(PERMISSIONS.ORDER_APPROVE), validate(updateOrderStatusSchema), orderController.updateStatus);

// Itens de pedidos PENDENTES — admin ou o próprio operador que criou o pedido
router.put('/:id/items', validate(updateOrderItemsSchema), orderController.updateItems);
router.post('/:id/items', validate(addOrderItemsSchema), orderController.addItems);

// Devoluções (somente admin/almoxarifado, que recebe o material de volta)
router.post('/:id/returns', requirePermission(PERMISSIONS.ORDER_RETURN), validate(orderReturnSchema), orderController.addReturn);
router.delete('/:id/returns/:returnId', requirePermission(PERMISSIONS.ORDER_RETURN), orderController.removeReturn);

// Entrega e recebimento (sem papel)
const delivery = require('../controllers/deliveryController');
router.post('/:id/deliver', requirePermission(PERMISSIONS.ORDER_DELIVER), delivery.markDelivered);
router.post('/:id/receipt', requirePermission(PERMISSIONS.ORDER_DELIVER), delivery.confirmAtCounter);

module.exports = router;
