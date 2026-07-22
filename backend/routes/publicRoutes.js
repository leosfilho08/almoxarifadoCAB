const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');

const router = express.Router();

/**
 * Rota pública para visualizar detalhes da etiqueta.
 * Lê o productId da URL e um possível orderId da query string.
 */
router.get('/label/:productId', async (req, res, next) => {
    try {
        const { productId } = req.params;
        const { orderId } = req.query;

        // Buscar Produto (populando a categoria para mostrar o nome)
        const product = await Product.findById(productId).populate('category', 'name');
        
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        let orderInfo = null;

        // Se houver um Order ID, buscar informações do Pedido
        if (orderId) {
            const order = await Order.findById(orderId)
                .populate('sector', 'name');

            if (order) {
                // Encontrar o item específico no pedido para mostrar a quantidade autorizada, se necessário
                const orderItem = order.items.find(item => item.productId.toString() === productId);

                orderInfo = {
                    id: order._id,
                    sectorName: order.sector ? order.sector.name : 'N/A',
                    status: order.status,
                    createdAt: order.createdAt,
                    quantityInOrder: orderItem ? orderItem.quantity : null,
                    comments: order.comments
                };
            }
        }

        res.json({
            product: {
                id: product._id,
                name: product.name,
                description: product.description,
                categoryName: product.category ? product.category.name : 'Sem Categoria',
                price: product.price,
                unit: product.unit,
            },
            order: orderInfo
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;
