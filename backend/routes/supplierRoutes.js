const express = require('express');
const supplierController = require('../controllers/genericController')(require('../models/Supplier'));
const { authenticateToken, authenticateAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { supplierSchema } = require('../validators/supplierValidator');

const router = express.Router();

router.get('/', authenticateToken, supplierController.getAll);
router.get('/:id', authenticateToken, supplierController.getById);

const ProductEntry = require('../models/ProductEntry');

router.post('/', authenticateAdmin, validate(supplierSchema), supplierController.create);
router.put('/:id', authenticateAdmin, validate(supplierSchema), supplierController.update);

router.delete('/:id', authenticateAdmin, async (req, res, next) => {
    try {
        const { id } = req.params;
        const Supplier = require('../models/Supplier');
        
        // Verifica se o fornecedor está em uso em entradas de produtos
        const isUsed = await ProductEntry.exists({ supplierId: id });
        
        if (isUsed) {
            await Supplier.findByIdAndUpdate(id, { isActive: false });
            return res.status(200).json({ 
                message: 'Fornecedor desativado com sucesso (mantido no histórico por estar vinculado a entradas de produtos).',
                softDeleted: true 
            });
        }
        
        // Se não estiver em uso, removemos fisicamente
        const document = await Supplier.findByIdAndDelete(id);
        if (!document) {
            return res.status(404).json({ message: 'Fornecedor não encontrado.' });
        }
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});

module.exports = router;
