const Product = require('../models/Product');
const createGenericController = require('./genericController');
const { logAudit } = require('../services/auditLogger');

const baseController = createGenericController(Product, 'category');

const productController = {
    ...baseController,
    // Admin pode corrigir a quantidade diretamente (ex: contagem física,
    // baixa por avaria). Diferente de entradas/pedidos/devoluções, isso não
    // vira uma linha de movimentação no Kardex — por isso registramos a
    // mudança com detalhe (valor antigo -> novo) no log de auditoria, para
    // que qualquer divergência encontrada num relatório histórico possa ser
    // rastreada até aqui.
    update: async (req, res, next) => {
        try {
            const before = await Product.findById(req.params.id);
            if (!before) {
                return res.status(404).json({ message: 'Documento não encontrado.' });
            }

            const document = await Product.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true,
            }).populate('category');

            res.json(document);

            if (typeof req.body.quantity === 'number' && req.body.quantity !== before.quantity) {
                logAudit({
                    req,
                    action: 'product.quantity_manual_adjustment',
                    entity: 'Product',
                    entityId: document._id,
                    details: { productName: document.name, from: before.quantity, to: document.quantity },
                });
            } else {
                logAudit({ req, action: 'product.update', entity: 'Product', entityId: document._id });
            }
        } catch (error) {
            next(error);
        }
    },
};

module.exports = productController;
