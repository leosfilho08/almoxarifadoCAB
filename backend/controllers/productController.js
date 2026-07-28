const Product = require('../models/Product');
const createGenericController = require('./genericController');

const baseController = createGenericController(Product, 'category');

const productController = {
    ...baseController,
    // Estoque só pode mudar via entradas de NF-e, pedidos autorizados ou
    // devoluções (cada um com seu próprio rastro auditável). Edições diretas
    // de produto ignoram silenciosamente `quantity` para que o Kardex e os
    // relatórios de inventário nunca percam a rastreabilidade do saldo.
    update: async (req, res, next) => {
        const { quantity, ...allowedUpdates } = req.body;
        req.body = allowedUpdates;
        return baseController.update(req, res, next);
    },
};

module.exports = productController;
