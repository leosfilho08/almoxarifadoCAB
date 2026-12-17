const PurchaseRequest = require('../models/PurchaseRequest');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { can } = require('../config/permissions');
const { PERMISSIONS } = require('../config/permissions');
const { buscarSemelhantes, paraCliente, podeIr, STATUS } = require('../utils/solicitacaoCompra');

const erro = (statusCode, message, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });

const POPULATE = [
    { path: 'requestedBy', select: 'name username' },
    { path: 'decidedBy', select: 'name username' },
    { path: 'sectorId', select: 'name' },
    { path: 'productId', select: 'name description unit quantity photo category reorderPoint', populate: { path: 'category', select: 'name' } },
];

/** Quem gerencia as solicitações (aprova, recusa, marca como comprada): almoxarife, aprovador e admin. */
const gerencia = (user) => can(user, PERMISSIONS.ENTRY_WRITE) || can(user, PERMISSIONS.ORDER_APPROVE);

const proximoNumero = async () => {
    const ano = new Date().getFullYear();
    const n = await PurchaseRequest.countDocuments({ number: new RegExp(`^SC-${ano}-`) });
    return `SC-${ano}-${String(n + 1).padStart(4, '0')}`;
};

const produtosAtivos = () => Product.find({ isActive: { $ne: false } })
    .select('name description aliases barcode unit quantity looseQuantity reservedUnits reorderPoint photo category isActive')
    .populate('category', 'name').lean();

/** GET /check?q=  → o que já existe no estoque parecido com o que a pessoa digitou. */
exports.check = async (req, res, next) => {
    try {
        const q = [req.query.q, req.query.description].filter(Boolean).join(' ');
        const achados = buscarSemelhantes(req.query.q ? q : '', await produtosAtivos());
        res.json({ similares: achados.map(paraCliente) });
    } catch (e) { next(e); }
};

exports.create = async (req, res, next) => {
    try {
        const b = req.body;
        const produtos = await produtosAtivos();
        let produto = null;
        if (b.productId) {
            produto = produtos.find((p) => String(p._id) === String(b.productId));
            if (!produto) throw erro(400, 'O produto escolhido não está mais ativo no estoque.');
        }
        // Item novo (sem produto ligado): se já existe algo parecido, a pessoa precisa confirmar que é diferente
        const similares = produto ? [] : buscarSemelhantes(b.name, produtos);
        if (similares.length && !b.confirmarDiferente) {
            return res.status(409).json({
                code: 'ITEM_EXISTENTE',
                message: 'Já existe no estoque algo parecido com o que você pediu. Confira e confirme se é mesmo um item diferente.',
                similares: similares.map(paraCliente),
            });
        }
        const gestor = gerencia(req.user);
        const doc = await PurchaseRequest.create({
            number: await proximoNumero(),
            name: produto ? produto.name : b.name,
            description: b.description || '',
            quantity: Number(b.quantity),
            unit: b.unit || produto?.unit || 'un',
            urgency: b.urgency || 'Normal',
            justification: b.justification || '',
            productId: produto ? produto._id : null,
            sectorId: b.sectorId || null,
            requestedBy: req.user._id || req.user.id,
            // quem gerencia já registra aprovada: não precisa aprovar o próprio pedido
            status: gestor ? 'Aprovada' : 'Pendente',
            decidedBy: gestor ? (req.user._id || req.user.id) : undefined,
            decidedAt: gestor ? new Date() : undefined,
            confirmouDiferente: !!b.confirmarDiferente && !produto,
            similaresMostrados: similares.map((s) => ({ productId: s.produto._id, name: s.produto.name, score: s.score })),
        });
        registrarAuditoria(req, { acao: 'criar', entidade: 'solicitação de compra', entidadeId: doc._id, descricao: `${doc.number} — ${doc.name} (${doc.quantity} ${doc.unit})${produto ? ' · reposição' : similares.length ? ' · item novo confirmado' : ' · item novo'}` });
        res.status(201).json(toClient(await PurchaseRequest.findById(doc._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};

/** Gestor vê todas; os demais, só as próprias. ?status=Pendente,Aprovada filtra. */
exports.getAll = async (req, res, next) => {
    try {
        const filtro = {};
        if (!gerencia(req.user) && !can(req.user, PERMISSIONS.ORDER_READ_ALL)) filtro.requestedBy = req.user._id || req.user.id;
        if (req.query.status) {
            const lista = String(req.query.status).split(',').filter((s) => STATUS.includes(s));
            if (lista.length) filtro.status = { $in: lista };
        }
        const docs = await PurchaseRequest.find(filtro).sort({ createdAt: -1 }).limit(500).populate(POPULATE).lean();
        res.json(docs.map(toClient));
    } catch (e) { next(e); }
};

exports.setStatus = async (req, res, next) => {
    try {
        const doc = await PurchaseRequest.findById(req.params.id);
        if (!doc) throw erro(404, 'Solicitação não encontrada.');
        const { status, note } = req.body;
        const dono = String(doc.requestedBy) === String(req.user._id || req.user.id);
        const gestor = gerencia(req.user);
        // O solicitante só desiste da própria solicitação enquanto ninguém decidiu
        const soCancelaPropria = !gestor && dono && doc.status === 'Pendente' && status === 'Cancelada';
        if (!gestor && !soCancelaPropria) throw erro(403, 'Você não tem permissão para alterar esta solicitação.');
        if (!podeIr(doc.status, status)) throw erro(400, `Não é possível passar de "${doc.status}" para "${status}".`);
        if (status === 'Recusada' && !String(note || '').trim()) throw erro(400, 'Explique o motivo da recusa para o solicitante entender.');
        const antes = doc.status;
        doc.status = status;
        doc.decidedBy = req.user._id || req.user.id; doc.decidedAt = new Date();
        doc.decisionNote = String(note || '').slice(0, 500);
        if (status === 'Comprada') doc.purchasedAt = new Date();
        await doc.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'solicitação de compra', entidadeId: doc._id, descricao: `${doc.number}: ${antes} → ${status}${note ? ` (${String(note).slice(0, 120)})` : ''}` });
        res.json(toClient(await PurchaseRequest.findById(doc._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};
