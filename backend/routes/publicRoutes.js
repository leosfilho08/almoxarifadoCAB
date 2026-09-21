const express = require('express');
const Product = require('../models/Product');
const Order = require('../models/Order');

const router = express.Router();
const { getPublicUrl, listLanAddresses } = require('../utils/network');

/**
 * GET /public/config — endereço que os outros equipamentos usam para acessar o sistema.
 * A tela de etiquetas usa este endereço nos QR Codes (nunca "localhost").
 */
router.get('/config', (req, res) => {
    const { url, source } = getPublicUrl();
    const port = Number(process.env.PORT) || 4000;
    res.json({
        publicUrl: url,
        source, // 'env' = definido no .env | 'auto' = detectado | 'none'
        candidates: listLanAddresses().map((a) => ({ interface: a.interface, url: `http://${a.address}${port === 80 ? '' : `:${port}`}` })),
    });
});

/**
 * Rota pública para visualizar detalhes da etiqueta.
 * Lê o productId da URL e um possível orderId da query string.
 */
router.get('/label/:productId', async (req, res, next) => {
    try {
        const { productId } = req.params;
        const { orderId } = req.query;

        // Buscar Produto (populando a categoria para mostrar o nome)
        if (!/^[a-f0-9]{24}$/i.test(productId)) {
            return res.status(404).json({ message: 'Etiqueta inválida.' });
        }
        const product = await Product.findById(productId).populate('category', 'name');
        
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        let orderInfo = null;

        // Se houver um Order ID, buscar informações do Pedido
        if (orderId && /^[a-f0-9]{24}$/i.test(String(orderId))) {
            const order = await Order.findById(orderId)
                .populate('sectorId', 'name');

            if (order) {
                // Encontrar o item específico no pedido para mostrar a quantidade autorizada, se necessário
                const orderItem = order.items.find(item => item.productId.toString() === productId);

                orderInfo = {
                    id: order._id,
                    sectorName: order.sectorId ? order.sectorId.name : 'N/A',
                    status: order.status,
                    createdAt: order.createdAt,
                    quantityInOrder: orderItem ? orderItem.quantity : null,
                    unitTypeInOrder: orderItem ? orderItem.unitType || 'pack' : null,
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
                fractionUnit: product.fractionUnit || '',
                unitsPerPack: product.unitsPerPack || 1,
            },
            order: orderInfo
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;
