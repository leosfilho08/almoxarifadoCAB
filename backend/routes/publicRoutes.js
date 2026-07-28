const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Patrimony = require('../models/Patrimony');

const router = express.Router();

/**
 * Rota pública para visualizar detalhes da etiqueta (QR Code). O mesmo ID
 * pode ser de um Produto ou de um Patrimônio — os dois usam o mesmo gerador
 * de etiquetas (pages/Labels.tsx), então tentamos os dois antes de retornar
 * 404, e o campo `type` no retorno diz ao frontend qual card renderizar.
 */
router.get('/label/:id', async (req, res, next) => {
    try {
        const { id } = req.params;
        const { orderId } = req.query;

        const product = await Product.findById(id).populate('category', 'name');
        if (product) {
            let orderInfo = null;

            if (orderId) {
                const order = await Order.findById(orderId).populate('sectorId', 'name');
                if (order) {
                    const orderItem = order.items.find(item => item.productId.toString() === id);
                    orderInfo = {
                        id: order._id,
                        sectorName: order.sectorId ? order.sectorId.name : 'N/A',
                        status: order.status,
                        createdAt: order.createdAt,
                        quantityInOrder: orderItem ? orderItem.quantity : null,
                        comments: order.comments
                    };
                }
            }

            return res.json({
                type: 'product',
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
        }

        const patrimony = await Patrimony.findById(id)
            .populate('sector', 'name')
            .populate('location', 'name')
            .populate('responsible', 'name');

        if (patrimony) {
            return res.json({
                type: 'patrimony',
                patrimony: {
                    id: patrimony._id,
                    name: patrimony.name,
                    description: patrimony.description,
                    tagNumber: patrimony.tagNumber,
                    status: patrimony.status,
                    sectorName: patrimony.sector ? patrimony.sector.name : 'N/A',
                    locationName: patrimony.location ? patrimony.location.name : null,
                    responsibleName: patrimony.responsible ? patrimony.responsible.name : null,
                    acquisitionDate: patrimony.acquisitionDate,
                    value: patrimony.value,
                }
            });
        }

        return res.status(404).json({ message: 'Item não encontrado (não é um produto nem um patrimônio válido).' });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
