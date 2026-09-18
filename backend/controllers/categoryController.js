const Category = require('../models/Category');
const Product = require('../models/Product');
const createGenericController = require('./genericController');

const categoryController = createGenericController(Category);

// Sobrescreve a função de deletar para adicionar validação
categoryController.remove = async (req, res, next) => {
    try {
        const categoryId = req.params.id;

        // Verifica se a categoria está sendo usada por algum produto
        const productInUse = await Product.findOne({ category: categoryId });
        if (productInUse) {
            return res.status(409).json({ message: 'Não é possível excluir a categoria, pois ela está sendo usada por um ou mais produtos.' });
        }

        const document = await Category.findByIdAndDelete(categoryId);
        if (!document) {
            return res.status(404).json({ message: 'Categoria não encontrada.' });
        }
        
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

module.exports = categoryController;
