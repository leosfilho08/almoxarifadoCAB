const mongoose = require('mongoose');
const ProductEntry = require('../models/ProductEntry');
const Product = require('../models/Product');
const createGenericController = require('./genericController');

// Inicializa o controlador genérico
const ENTRY_POPULATE = [
    { path: 'supplierId', select: 'name cnpj' },
    { path: 'registeredByUserId', select: 'name username' },
    { path: 'items.productId', select: 'name description unit price category isActive' },
];
const productEntryController = createGenericController(ProductEntry, ENTRY_POPULATE, { sort: { issueDate: -1 } });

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
        const populatedEntry = await ProductEntry.findById(entry._id).populate(ENTRY_POPULATE);
        
        // Retorna a resposta de sucesso
        res.status(201).json(populatedEntry);

    } catch (error) {
        console.error("Erro no cadastro da entrada de produto:", error);
        next(error);
    }
};



/** Soma quantidades por produto: { productId: qty } */
const qtyByProduct = (items = []) => {
    const map = new Map();
    for (const it of items) {
        const id = String(it.productId?._id || it.productId);
        map.set(id, (map.get(id) || 0) + (Number(it.quantity) || 0));
    }
    return map;
};

/**
 * Aplica ao estoque a diferença entre dois conjuntos de itens.
 * Bloqueia a operação se algum produto ficaria com estoque negativo.
 */
const applyStockDiff = async (oldItems, newItems) => {
    const before = qtyByProduct(oldItems);
    const after = qtyByProduct(newItems);
    const ids = new Set([...before.keys(), ...after.keys()]);
    const diffs = [];
    for (const id of ids) {
        const delta = (after.get(id) || 0) - (before.get(id) || 0);
        if (delta !== 0) diffs.push({ id, delta });
    }
    if (!diffs.length) return;

    const negatives = diffs.filter((d) => d.delta < 0);
    if (negatives.length) {
        const products = await Product.find({ _id: { $in: negatives.map((d) => d.id) } }).select('name quantity').lean();
        const byId = new Map(products.map((p) => [String(p._id), p]));
        const blocked = negatives.filter((d) => (byId.get(d.id)?.quantity || 0) + d.delta < 0);
        if (blocked.length) {
            const names = blocked.map((d) => byId.get(d.id)?.name || 'Produto removido').join(', ');
            const err = new Error(`Não é possível reduzir a entrada: o estoque atual já foi consumido para ${names}.`);
            err.statusCode = 400;
            throw err;
        }
    }
    await Product.bulkWrite(diffs.map((d) => ({ updateOne: { filter: { _id: d.id }, update: { $inc: { quantity: d.delta } } } })));
};

/** PUT /productEntries/:id — atualiza a entrada e ajusta o estoque pela diferença. */
productEntryController.update = async (req, res, next) => {
    try {
        const entry = await ProductEntry.findById(req.params.id);
        if (!entry) return res.status(404).json({ message: 'Entrada não encontrada.' });

        const oldItems = entry.items.map((i) => ({ productId: i.productId, quantity: i.quantity }));
        await applyStockDiff(oldItems, req.body.items || []);

        entry.invoiceNumber = req.body.invoiceNumber;
        entry.supplierId = req.body.supplierId;
        entry.issueDate = req.body.issueDate;
        entry.items = req.body.items;
        entry.notes = req.body.notes || '';
        if (req.body.discount !== undefined) entry.discount = req.body.discount;
        await entry.save();

        // Atualiza o último preço de compra dos produtos da nota
        await Product.bulkWrite(entry.items.map((i) => ({ updateOne: { filter: { _id: i.productId }, update: { $set: { price: i.price } } } })));

        const populated = await ProductEntry.findById(entry._id).populate(ENTRY_POPULATE);
        res.json(populated);
    } catch (error) {
        next(error);
    }
};

/** DELETE /productEntries/:id — remove a entrada e estorna o estoque. */
productEntryController.remove = async (req, res, next) => {
    try {
        const entry = await ProductEntry.findById(req.params.id);
        if (!entry) return res.status(404).json({ message: 'Entrada não encontrada.' });
        await applyStockDiff(entry.items, []);
        await entry.deleteOne();
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

module.exports = productEntryController;