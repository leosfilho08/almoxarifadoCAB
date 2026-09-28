const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const validate = require('../middleware/validate');
const { categorySchema } = require('../validators/categoryValidator');

const router = express.Router();

router.get('/', authenticateToken, categoryController.getAll);
router.get('/:id', authenticateToken, categoryController.getById);

router.post('/', requirePermission(PERMISSIONS.CATEGORY_WRITE), validate(categorySchema), categoryController.create);
router.put('/:id', requirePermission(PERMISSIONS.CATEGORY_WRITE), validate(categorySchema), categoryController.update);
const Product = require('../models/Product');
const Category = require('../models/Category');

router.delete('/:id', requirePermission(PERMISSIONS.CATEGORY_WRITE), async (req, res, next) => {
    try {
        const { id } = req.params;
        
        // Verifica se a categoria está em uso em produtos
        const isUsed = await Product.exists({ category: id });
        
        if (isUsed) {
            await Category.findByIdAndUpdate(id, { isActive: false });
            return res.status(200).json({ 
                message: 'Categoria desativada com sucesso (mantida no histórico por estar vinculada a produtos).',
                softDeleted: true 
            });
        }
        
        // Se não estiver em uso, removemos fisicamente
        const document = await Category.findByIdAndDelete(id);
        if (!document) {
            return res.status(404).json({ message: 'Categoria não encontrada.' });
        }
        res.status(204).send();
    } catch (error) {
        next(error);
    }
});

module.exports = router;
