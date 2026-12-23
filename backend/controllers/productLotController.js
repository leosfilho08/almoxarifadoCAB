const mongoose = require('mongoose');
const ProductLot = require('../models/ProductLot');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { dataDeValidade } = require('../utils/validade');
const { lotesAbertos } = require('../utils/lotes');
const { registrarAuditoria } = require('../utils/audit');

const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;

/** GET /product-lots — lotes abertos, do que vence primeiro para o último. */
exports.list = async (req, res, next) => {
    try { res.json(toClient(await lotesAbertos())); } catch (e) { next(e); }
};

/** POST /product-lots */
exports.create = async (req, res, next) => {
    try {
        const { productId } = req.body || {};
        const expiryDate = dataDeValidade(req.body?.expiryDate);
        const quantity = Number(req.body?.quantity);
        if (!ehId(productId)) return res.status(400).json({ message: 'Escolha o produto.' });
        if (!expiryDate) return res.status(400).json({ message: 'Informe a data de validade.' });
        if (!(quantity > 0) || quantity > 1000000) return res.status(400).json({ message: 'Informe a quantidade desse lote.' });
        const produto = await Product.findById(productId).select('name').lean();
        if (!produto) return res.status(404).json({ message: 'Produto não encontrado.' });
        const lote = await ProductLot.create({
            productId, expiryDate, quantity, lotCode: String(req.body.lotCode || '').trim().slice(0, 40),
            createdBy: req.user.id, createdByName: req.user.name || '',
        });
        registrarAuditoria(req, { acao: 'criar', entidade: 'validade', entidadeId: lote._id, descricao: `Registrou validade de ${produto.name}: ${quantity} até ${expiryDate.toISOString().slice(0, 10).split('-').reverse().join('/')}` });
        res.status(201).json(toClient(lote.toObject ? lote.toObject() : lote));
    } catch (e) { next(e); }
};

/** POST /product-lots/:id/close — tira do controle (descartado, acabou, lançado errado). Não mexe no estoque. */
exports.close = async (req, res, next) => {
    try {
        const motivo = String(req.body?.reason || '').trim().slice(0, 200);
        if (motivo.length < 3) return res.status(400).json({ message: 'Informe o motivo.' });
        const lote = ehId(req.params.id) ? await ProductLot.findById(req.params.id) : null;
        if (!lote) return res.status(404).json({ message: 'Lote não encontrado.' });
        if (lote.closedAt) return res.status(400).json({ message: 'Este lote já foi retirado do controle.' });
        lote.closedAt = new Date();
        lote.closedReason = motivo;
        await lote.save();
        registrarAuditoria(req, { acao: 'encerrar', entidade: 'validade', entidadeId: lote._id, descricao: `Retirou um lote do controle de validade: ${motivo}` });
        res.json(toClient(lote.toObject ? lote.toObject() : lote));
    } catch (e) { next(e); }
};
