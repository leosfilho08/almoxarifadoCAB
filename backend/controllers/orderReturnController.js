const OrderReturn = require('../models/OrderReturn');
const Order = require('../models/Order');
const Product = require('../models/Product');
const createGenericController = require('./genericController');

const orderReturnController = createGenericController(OrderReturn, 'orderId returnedBy items.productId');

orderReturnController.create = async (req, res, next) => {
    try {
        const { orderId, items, reason } = req.body;
        
        // 1. Validar se o pedido existe e está autorizado
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Pedido não encontrado.' });
        }
        if (order.status !== 'Autorizado') {
            return res.status(400).json({ message: 'Apenas pedidos autorizados podem ter devoluções.' });
        }

        // 2. Criar a devolução
        const returnData = {
            orderId,
            items,
            reason,
            returnedBy: req.user.id
        };
        
        const newReturn = await OrderReturn.create(returnData);

        // 3. Incrementar estoque (Bulk Write)
        const bulkOperations = items.map(item => ({
            updateOne: {
                filter: { _id: item.productId },
                update: { $inc: { quantity: item.quantity } }
            }
        }));

        if (bulkOperations.length > 0) {
            try {
                await Product.bulkWrite(bulkOperations);
            } catch (bulkError) {
                // MongoDB standalone não suporta transação multi-documento entre
                // OrderReturn e Product: se o reforço de estoque falhar, desfaz a
                // devolução já criada para não deixar o sistema inconsistente.
                await OrderReturn.findByIdAndDelete(newReturn._id);
                throw bulkError;
            }
        }

        const populatedReturn = await OrderReturn.findById(newReturn._id)
            .populate('orderId returnedBy items.productId');
            
        res.status(201).json(populatedReturn);
    } catch (error) {
        console.error("Erro ao processar devolução:", error);
        next(error);
    }
};

module.exports = orderReturnController;
