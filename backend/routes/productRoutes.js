const express = require('express');
const Product = require('../models/Product');
const productController = require('../controllers/productController');
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { productCreateSchema, productUpdateSchema } = require('../validators/productValidator');

const router = express.Router();

// Acesso público para listar e ver produtos
router.get('/', authenticateToken, async (req, res, next) => {
    try {
        const { includeInactive } = req.query;
        let query = { isActive: { $ne: false } };
        
        if (includeInactive === 'true') {
            query = {}; // Retorna tudo
        }

        const products = await Product.find(query).populate('category');
        res.json(products);
    } catch (error) {
        next(error);
    }
});
router.get('/:id', authenticateToken, productController.getById);

// Acesso de admin para criar, atualizar e deletar
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');

// Acesso de admin para criar, atualizar e deletar
router.post('/', authenticateAdmin, validate(productCreateSchema), productController.create);
router.put('/:id', authenticateAdmin, validate(productUpdateSchema), productController.update);

router.delete('/:id', authenticateAdmin, async (req, res, next) => {
    try {
        const { id } = req.params;
        
        // Verifica se o produto existe
        const product = await Product.findById(id);
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        // Se o produto está em uso, fazemos Soft Delete (desativação)
        const [isUsedInOrder, isUsedInEntry] = await Promise.all([
            Order.exists({ 'items.productId': id }),
            ProductEntry.exists({ 'items.productId': id })
        ]);
        
        if (isUsedInOrder || isUsedInEntry) {
            product.isActive = false;
            await product.save();
            return res.status(200).json({ 
                message: 'Produto desativado com sucesso (mantido no histórico por estar vinculado a pedidos ou entradas).',
                softDeleted: true 
            });
        }

        // Se NÃO está em uso, podemos remover fisicamente (opcional, ou manter soft delete para tudo)
        // Para consistência total solicitada, vamos usar soft delete para tudo ou seguir o padrão de remover se livre.
        // O usuário pediu "possibilidade de excluir... vinculado a um pedido".
        // Vou manter a remoção física se estiver livre para não entulhar o banco sem necessidade,
        // mas o soft delete resolve o problema do "vínculo".
        
        await Product.findByIdAndDelete(id);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});

module.exports = router;
