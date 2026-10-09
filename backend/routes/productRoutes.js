const express = require('express');
const Product = require('../models/Product');
const productController = require('../controllers/genericController')(Product, 'category');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { productSchema } = require('../validators/productValidator');
const toClient = require('../utils/toClient');

const router = express.Router();

// Listagem de produtos (usuários autenticados)
router.get('/', authenticateToken, async (req, res, next) => {
    try {
        const { includeInactive } = req.query;
        let query = { isActive: { $ne: false } };
        
        if (includeInactive === 'true') {
            query = {}; // Retorna tudo
        }

        const products = await Product.find(query).sort({ name: 1 }).populate({ path: 'category', select: 'name' }).lean();
        res.json(toClient(products));
    } catch (error) {
        next(error);
    }
});
router.get('/:id', authenticateToken, productController.getById);

// Acesso de admin para criar, atualizar e deletar
const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');

// Acesso de admin para criar, atualizar e deletar
router.post('/', requirePermission(PERMISSIONS.PRODUCT_WRITE), validate(productSchema), productController.create);
router.put('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), validate(productSchema), productController.update);

router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_WRITE), async (req, res, next) => {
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

// Fotos dos produtos
const multer = require('multer');
const fotos = require('../controllers/productPhotoController');
const uploadFoto = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 2 } });
router.get('/photo-suggestion', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.suggest);
router.get('/photo-proxy', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.proxy);
router.post('/:id/photo', requirePermission(PERMISSIONS.PRODUCT_WRITE), uploadFoto.fields([{ name: 'photo', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]), fotos.upload);
router.delete('/:id/photo', requirePermission(PERMISSIONS.PRODUCT_WRITE), fotos.remove);

module.exports = router;
