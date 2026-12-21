const fs = require('fs');
const path = require('path');
const ConferenceList = require('../models/ConferenceList');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { sugerir, progresso, validarDecisao } = require('../utils/conferencia');

const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const ARQUIVO = path.join(__dirname, '..', 'data', 'conferencia-almox-2026-12.json');
const uid = (req) => String(req.user._id || req.user.id);

/** Listas existentes (sem as linhas), com o andamento. */
exports.list = async (req, res, next) => {
    try {
        const listas = await ConferenceList.find().sort({ createdAt: -1 }).lean();
        res.json(listas.map((l) => toClient({ _id: l._id, name: l.name, source: l.source, createdAt: l.createdAt, progresso: progresso(l.items) })));
    } catch (e) { next(e); }
};

/** Uma lista com as sugestões do estoque para as linhas ainda não decididas. */
exports.getById = async (req, res, next) => {
    try {
        const lista = await ConferenceList.findById(req.params.id)
            .populate({ path: 'items.productId', select: 'name description unit quantity looseQuantity category', populate: { path: 'category', select: 'name' } }).lean();
        if (!lista) throw erro(404, 'Lista não encontrada.');
        const produtos = await Product.find({ isActive: { $ne: false } }).select('name description unit quantity looseQuantity aliases barcode category isActive').populate('category', 'name').lean();
        const items = lista.items.map((it) => {
            const vinculado = it.productId && it.productId._id ? it.productId : null;
            return { ...it, productId: vinculado ? String(vinculado._id) : null, produto: vinculado
                ? { id: String(vinculado._id), name: vinculado.name, unit: vinculado.unit, quantity: vinculado.quantity || 0, looseQuantity: vinculado.looseQuantity || 0, category: vinculado.category?.name || '' } : null,
            sugestoes: it.decision === 'Pendente' ? sugerir(it, produtos) : [] };
        });
        res.json(toClient({ ...lista, items, progresso: progresso(lista.items) }));
    } catch (e) { next(e); }
};

/** Cria a lista a partir do arquivo que acompanha o sistema (ou do JSON enviado). Não duplica a mesma origem. */
exports.importar = async (req, res, next) => {
    try {
        const dados = req.body && req.body.items ? req.body : JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
        if (dados.source && await ConferenceList.exists({ source: dados.source })) throw erro(409, 'Esta lista já foi importada.');
        const lista = await ConferenceList.create({ name: dados.name, source: dados.source || '', items: dados.items, struck: dados.struck || [], createdBy: uid(req) });
        registrarAuditoria(req, { acao: 'criar', entidade: 'lista de conferência', entidadeId: lista._id, descricao: `${lista.name}: ${lista.items.length} linhas` });
        res.status(201).json(toClient({ _id: lista._id, name: lista.name, progresso: progresso(lista.items) }));
    } catch (e) { next(e); }
};

/** Decide uma linha: vincular a um produto, marcar como novo, ignorar ou voltar a pendente. */
exports.setItem = async (req, res, next) => {
    try {
        const ref = Number(req.params.ref);
        const { decision, productId, confirmedQuantity, userNote } = req.body;
        const msg = validarDecisao({ decision, productId });
        if (msg) throw erro(400, msg);
        if (productId && !(await Product.exists({ _id: productId }))) throw erro(404, 'Produto não encontrado.');
        const lista = await ConferenceList.findById(req.params.id);
        if (!lista) throw erro(404, 'Lista não encontrada.');
        const item = lista.items.find((i) => i.ref === ref);
        if (!item) throw erro(404, 'Linha não encontrada.');
        item.decision = decision;
        item.productId = decision === 'Vinculado' ? productId : null;
        if (confirmedQuantity !== undefined) item.confirmedQuantity = confirmedQuantity;
        if (userNote !== undefined) item.userNote = userNote;
        item.decidedBy = decision === 'Pendente' ? undefined : uid(req);
        item.decidedAt = decision === 'Pendente' ? undefined : new Date();
        await lista.save();
        res.json({ ok: true, progresso: progresso(lista.items) });
    } catch (e) { next(e); }
};
