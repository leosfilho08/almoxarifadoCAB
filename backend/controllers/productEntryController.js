const mongoose = require('mongoose');
const ProductEntry = require('../models/ProductEntry');
const Product = require('../models/Product');
const createGenericController = require('./genericController');

// Inicializa o controlador genérico
const productEntryController = createGenericController(ProductEntry, 'supplierId registeredByUserId items.productId');

/**
 * @description Sobrescreve a função 'create' para cadastrar uma nova entrada de produto, 
 * atualizar o estoque dos produtos envolvidos e seu preço de compra.
 * ⚠️ Importante: O uso de transações foi removido para evitar o erro 
 * 'Transaction numbers are only allowed on a replica set member'.
 */
productEntryController.create = async (req, res, next) => {
    try {
        const entryData = {
            ...req.body,
            registeredByUserId: req.user.id,
        };
        
        const entry = await ProductEntry.create(entryData); 

        // 2. Prepara e Executa a Atualização de Estoque e Preço (usando Bulk Write)
        
        // Mapeia os itens da entrada para criar as operações de atualização em massa
        const bulkOperations = entry.items.map(item => ({
            updateOne: {
                // Filtra o produto pelo ID
                filter: { _id: item.productId },
                // Define as atualizações:
                update: {
                    // $inc: Incrementa a quantidade atual do produto (estoque)
                    $inc: { quantity: item.quantity },
                    // $set: Define o novo preço de compra (item.price)
                    $set: { price: item.price } 
                }
            }
        }));

        // Executa todas as atualizações de uma só vez para maior eficiência
        if (bulkOperations.length > 0) {
            await Product.bulkWrite(bulkOperations); 
        }

        // 3. Popula os dados e Retorna a Resposta
        // Busca a entrada recém-criada e preenche os dados de Fornecedor, Usuário e Produtos
        const populatedEntry = await ProductEntry.findById(entry._id).populate('supplierId registeredByUserId items.productId');
        
        // Retorna a resposta de sucesso
        res.status(201).json(populatedEntry);

    } catch (error) {
        console.error("Erro no cadastro da entrada de produto:", error);
        next(error);
    }
};


module.exports = productEntryController;