const mongoose = require('mongoose');
const ProductEntry = require('../models/ProductEntry');
const Product = require('../models/Product');
const createGenericController = require('./genericController');
const { perPack, isFractionable } = require('../utils/stock');
const { registrarAuditoria } = require('../utils/audit');
const { atribuirProdutos } = require('./storageLocationController');
const { soEstoque, normalizarConsumo, temConsumo } = require('../utils/consumoDireto');
const compraRapida = require('../utils/compraRapida');
const { sincronizarValidades } = require('../utils/validadeEntrada');

/** '' no local ou na validade do item = não informado (o Mongoose não converte '' em ObjectId). */
const limparItens = (items) => (Array.isArray(items) ? items.map((i) => {
    const { storageLocationId, expiryDate, ...resto } = i || {};
    return { ...resto, ...(storageLocationId ? { storageLocationId } : {}), ...(expiryDate ? { expiryDate } : {}) };
}) : items);
/** O local escolhido na entrada passa a ser o local do produto. */
const guardarLocais = (items) => atribuirProdutos((items || []).filter((i) => i.storageLocationId).map((i) => ({ productId: String(i.productId?._id || i.productId), storageLocationId: String(i.storageLocationId) })));

// Inicializa o controlador genérico
const ENTRY_POPULATE = [
    { path: 'supplierId', select: 'name cnpj' },
    { path: 'registeredByUserId', select: 'name username' },
    { path: 'items.productId', select: 'name description unit price category isActive' },
    { path: 'consumo.sectorId', select: 'name' },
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
        let entryData = {
            ...req.body,
            items: limparItens(req.body.items),
            registeredByUserId: req.user.id,
        };
        if (entryData.compraRapida) entryData = await compraRapida.completar(entryData);   // consumo direto; número e fornecedor opcionais
        else delete entryData.compraRapida;
        // "Uso e consumo": exige o setor e guarda quem consumiu
        const consumo = await normalizarConsumo(entryData.items, req.body.consumo);
        if (consumo) entryData.consumo = consumo; else delete entryData.consumo;
        
        const entry = await ProductEntry.create(entryData); 
        await require('../utils/notasFiscais').marcarLancada(entryData.accessKey, entry._id).catch(() => {});   // nota baixada da Receita sai da fila

        // 2. Prepara e Executa a Atualização de Estoque e Preço (usando Bulk Write)
        
        // Mapeia os itens da entrada para criar as operações de atualização em massa
        // Soma ao estoque pelo MESMO cálculo usado na edição e na exclusão:
        // itens comprados na unidade menor (ex.: 339 g) são convertidos para a unidade de estoque.
        await applyStockDiff([], soEstoque(entry.items));   // itens de consumo direto não mexem no saldo
        const nConsumo = entry.items.length - soEstoque(entry.items).length;
        registrarAuditoria(req, { acao: 'criar', entidade: 'nota fiscal', entidadeId: entry._id, descricao: `Lançou ${entry.compraRapida ? 'a compra rápida' : 'a NF'} ${entry.invoiceNumber} (${entry.items.length} item(ns)${nConsumo ? `, ${nConsumo} de uso e consumo` : ''})` });

        // Atualiza o último preço de compra (sempre o preço da unidade de estoque)
        if (entry.items.length) {
            await Product.bulkWrite(entry.items.map((item) => ({
                updateOne: { filter: { _id: item.productId }, update: { $set: { price: item.price } } },
            })));
        }

        await guardarLocais(soEstoque(entry.items));
        await sincronizarValidades(req, entry);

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



/**
 * Soma as quantidades por produto em UNIDADES BÁSICAS.
 * Item em unidade de estoque (ex.: 2 Quilo) vira 2 × 1000 = 2000 g;
 * item fracionado (ex.: 339 Grama) entra como 339.
 */
const qtyByProduct = (items = [], productsById = new Map()) => {
    const map = new Map();
    for (const it of items) {
        const id = String(it.productId?._id || it.productId);
        const p = productsById.get(id) || it.productId;
        const base = it.unitType === 'fraction' ? 1 : perPack(p);
        map.set(id, (map.get(id) || 0) + (Number(it.quantity) || 0) * base);
    }
    return map;
};

/**
 * Aplica ao estoque a diferença entre dois conjuntos de itens.
 * Bloqueia a operação se algum produto ficaria com estoque negativo.
 */
const applyStockDiff = async (oldItems, newItems) => {
    const idsEnvolvidos = [...new Set([...oldItems, ...newItems].map((i) => String(i.productId?._id || i.productId)))];
    const produtos = await Product.find({ _id: { $in: idsEnvolvidos } }).select('name quantity looseQuantity unit fractionUnit unitsPerPack').lean();
    const porId = new Map(produtos.map((p) => [String(p._id), p]));

    const before = qtyByProduct(oldItems, porId);
    const after = qtyByProduct(newItems, porId);
    const ids = new Set([...before.keys(), ...after.keys()]);
    const diffs = [];
    for (const id of ids) {
        const delta = (after.get(id) || 0) - (before.get(id) || 0);
        if (delta !== 0) diffs.push({ id, delta });
    }
    if (!diffs.length) return;

    // Saldo atual em unidades básicas (embalagens × fração + avulsas)
    const saldoBase = (p) => (p ? (p.quantity || 0) * perPack(p) + (isFractionable(p) ? p.looseQuantity || 0 : 0) : 0);
    const blocked = diffs.filter((d) => d.delta < 0 && saldoBase(porId.get(d.id)) + d.delta < 0);
    if (blocked.length) {
        const names = blocked.map((d) => porId.get(d.id)?.name || 'Produto removido').join(', ');
        const err = new Error(`Não é possível reduzir a entrada: o estoque atual já foi consumido para ${names}.`);
        err.statusCode = 400;
        throw err;
    }

    // Aplica a diferença: múltiplos da embalagem viram unidades fechadas; o resto, avulsas
    const escritas = diffs.map((d) => {
        const p = porId.get(d.id);
        const tamanho = perPack(p);
        if (!isFractionable(p) || d.delta % tamanho === 0) {
            return { updateOne: { filter: { _id: d.id }, update: { $inc: { quantity: d.delta / tamanho } } } };
        }
        const total = saldoBase(p) + d.delta;
        const embalagens = Math.floor(total / tamanho);
        const avulsas = total - embalagens * tamanho;
        return { updateOne: { filter: { _id: d.id }, update: { $set: { quantity: embalagens, looseQuantity: avulsas } } } };
    });
    await Product.bulkWrite(escritas);
};

/** PUT /productEntries/:id — atualiza a entrada e ajusta o estoque pela diferença. */
productEntryController.update = async (req, res, next) => {
    try {
        const entry = await ProductEntry.findById(req.params.id);
        if (!entry) return res.status(404).json({ message: 'Entrada não encontrada.' });

        let novosItens = limparItens(req.body.items) || [];
        if (entry.compraRapida) novosItens = compraRapida.comoConsumo(novosItens);   // continua sendo consumo direto
        const consumo = await normalizarConsumo(novosItens, req.body.consumo);
        // só o que está no estoque entra na conta do saldo (itens de consumo direto nunca mexeram nele)
        const oldItems = soEstoque(entry.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitType: i.unitType, destino: i.destino })));
        await applyStockDiff(oldItems, soEstoque(novosItens));

        entry.invoiceNumber = (entry.compraRapida ? req.body.invoiceNumber || entry.invoiceNumber : req.body.invoiceNumber);
        entry.supplierId = (entry.compraRapida ? req.body.supplierId || entry.supplierId : req.body.supplierId);
        entry.issueDate = req.body.issueDate;
        entry.items = novosItens;
        entry.consumo = consumo;
        entry.notes = req.body.notes || '';
        if (req.body.discount !== undefined) entry.discount = req.body.discount;
        await entry.save();

        // Atualiza o último preço de compra (o preço é sempre o da unidade de estoque)
        await Product.bulkWrite(entry.items.map((i) => ({ updateOne: { filter: { _id: i.productId }, update: { $set: { price: i.price } } } })));

        await guardarLocais(soEstoque(entry.items));
        await sincronizarValidades(req, entry);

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
        await applyStockDiff(soEstoque(entry.items), []);
        await entry.deleteOne();
        await sincronizarValidades(req, { _id: entry._id, items: [] });
        require('../utils/audit').registrarAuditoria(req, { acao: 'excluir', entidade: 'entrada', entidadeId: req.params.id, descricao: `Excluiu a entrada ${entry.invoiceNumber ? `NF ${entry.invoiceNumber}` : String(req.params.id).slice(-6).toUpperCase()} e estornou o estoque` });
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

module.exports = productEntryController;