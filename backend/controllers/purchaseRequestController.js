const PurchaseRequest = require('../models/PurchaseRequest');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { can } = require('../config/permissions');
const { PERMISSIONS } = require('../config/permissions');
const { buscarSemelhantes, paraCliente } = require('../utils/solicitacaoCompra');
const { STATUS, podeIr, negarMudanca, proximoNumeroDe } = require('../utils/fluxoCompra');

const erro = (statusCode, message, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });

const POPULATE = [
    { path: 'requestedBy', select: 'name username' },
    { path: 'decidedBy', select: 'name username' },
    { path: 'sectorId', select: 'name' },
    { path: 'productId', select: 'name description unit quantity photo category reorderPoint', populate: { path: 'category', select: 'name' } },
];

/** Quem enxerga todas as solicitações: almoxarife, aprovador, quem vê todos os pedidos e admin. */
const gerencia = (user) => can(user, PERMISSIONS.ENTRY_WRITE) || can(user, PERMISSIONS.ORDER_APPROVE) || can(user, PERMISSIONS.ORDER_READ_ALL);
const uid = (req) => String(req.user._id || req.user.id);
const registrar = (doc, req, status, note = '', kind = 'status') => doc.history.push({ status, kind, at: new Date(), by: uid(req), byName: req.user.name || req.user.username || '', note: String(note || '').slice(0, 500) });

/** Próximo código SC-AAAA-NNNN: parte do maior já usado no ano (não repete mesmo com exclusões). */
const proximoNumero = async () => {
    const ano = new Date().getFullYear();
    const ultimo = await PurchaseRequest.findOne({ number: new RegExp(`^SC-${ano}-`) }).sort({ number: -1 }).select('number').lean();
    return proximoNumeroDe(ultimo?.number, ano);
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
        // Quem pode autorizar já registra autorizada (não autoriza o próprio pedido de novo); os demais vão para autorização
        const autoriza = can(req.user, PERMISSIONS.ORDER_APPROVE);
        const dados = {
            name: produto ? produto.name : b.name,
            description: b.description || '',
            quantity: Number(b.quantity),
            unit: b.unit || produto?.unit || 'un',
            urgency: b.urgency || 'Normal',
            category: b.category || 'Uso/Consumo',
            justification: b.justification || '',
            productId: produto ? produto._id : null,
            sectorId: b.sectorId || null,
            requestedBy: uid(req),
            status: autoriza ? 'Aprovada' : 'Pendente',
            decidedBy: autoriza ? uid(req) : undefined,
            decidedAt: autoriza ? new Date() : undefined,
            confirmouDiferente: !!b.confirmarDiferente && !produto,
            similaresMostrados: similares.map((s) => ({ productId: s.produto._id, name: s.produto.name, score: s.score })),
        };
        const entradas = [{ status: 'Pendente', at: new Date(), by: uid(req), byName: req.user.name || req.user.username || '', note: 'Solicitação enviada' }];
        if (autoriza) entradas.push({ status: 'Aprovada', at: new Date(), by: uid(req), byName: req.user.name || req.user.username || '', note: 'Autorizada ao registrar' });
        let doc;
        for (let tentativa = 0; ; tentativa++) {      // dois pedidos no mesmo segundo podem pegar o mesmo número: tenta de novo
            try { doc = await PurchaseRequest.create({ ...dados, number: await proximoNumero(), history: entradas }); break; }
            catch (e) { if (e.code !== 11000 || tentativa >= 5) throw e; }
        }
        registrarAuditoria(req, { acao: 'criar', entidade: 'solicitação de compra', entidadeId: doc._id, descricao: `${doc.number} — ${doc.name} (${doc.quantity} ${doc.unit})${produto ? ' · reposição' : similares.length ? ' · item novo confirmado' : ' · item novo'}` });
        res.status(201).json(toClient(await PurchaseRequest.findById(doc._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};

/** Gestor vê todas; os demais, só as próprias. ?status=Pendente,Aprovada filtra. */
exports.getAll = async (req, res, next) => {
    try {
        const filtro = {};
        if (!gerencia(req.user)) filtro.requestedBy = uid(req);
        if (req.query.status) {
            const lista = String(req.query.status).split(',').filter((s) => STATUS.includes(s));
            if (lista.length) filtro.status = { $in: lista };
        }
        const docs = await PurchaseRequest.find(filtro).sort({ createdAt: -1 }).limit(1000).populate(POPULATE).lean();
        res.json(docs.map(toClient));
    } catch (e) { next(e); }
};

/** Dados da compra: online exige a previsão de chegada; física pode já nascer "chegou". */
const lerCompra = (b = {}) => {
    const modo = b.mode;
    if (!['online', 'fisica'].includes(modo)) throw erro(400, 'Diga se a compra foi online ou física.');
    let previsao = null;
    if (modo === 'online') {
        previsao = b.expectedArrival ? new Date(`${String(b.expectedArrival).slice(0, 10)}T12:00:00Z`) : null;
        if (!previsao || Number.isNaN(previsao.getTime())) throw erro(400, 'Informe a previsão de chegada da compra online.');
    }
    return { modo, previsao, store: String(b.store || '').trim().slice(0, 160), tracking: String(b.trackingCode || '').trim().slice(0, 80), note: String(b.note || '').trim().slice(0, 500) };
};

exports.setStatus = async (req, res, next) => {
    try {
        const doc = await PurchaseRequest.findById(req.params.id);
        if (!doc) throw erro(404, 'Solicitação não encontrada.');
        const { status, note } = req.body;
        const dono = String(doc.requestedBy) === uid(req);
        if (!podeIr(doc.status, status)) throw erro(400, `Não é possível passar de "${doc.status}" para "${status}".`);
        const negado = negarMudanca(req.user, doc, status, { dono });
        if (negado) throw erro(403, negado);
        if (status === 'Recusada' && !String(note || '').trim()) throw erro(400, 'Explique o motivo para o solicitante entender.');

        const antes = doc.status;
        let nota = String(note || '').slice(0, 500);
        if (status === 'Comprada' || (status === 'Chegou' && antes === 'Aprovada')) {
            // Compra registrada agora (a física que já está em mãos vai direto para "Chegou")
            const c = lerCompra(req.body.purchase);
            doc.purchaseMode = c.modo; doc.store = c.store; doc.trackingCode = c.tracking; doc.expectedArrival = c.previsao; doc.purchaseNote = c.note;
            doc.purchasedAt = new Date();
            nota = [c.modo === 'online' ? 'Compra online' : 'Compra física', c.store && `em ${c.store}`, c.previsao && `previsão ${new Date(c.previsao).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}`, c.note].filter(Boolean).join(' · ');
            if (status === 'Chegou' && c.modo === 'online') throw erro(400, 'Compra online: registre como comprada e avise a chegada quando o material chegar.');
        }
        if (status === 'Chegou') { doc.arrivedAt = new Date(); nota = nota || 'Material chegou ao almoxarifado'; }
        if (status === 'Retirada') { doc.pickedUpAt = new Date(); nota = nota || 'Retirado pelo solicitante'; }
        if (['Aprovada', 'Recusada', 'Pendente', 'Cancelada'].includes(status)) {
            doc.decidedBy = uid(req); doc.decidedAt = new Date(); doc.decisionNote = String(note || '').slice(0, 500);
        }
        doc.status = status;
        registrar(doc, req, status, nota);
        await doc.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'solicitação de compra', entidadeId: doc._id, descricao: `${doc.number}: ${antes} → ${status}${nota ? ` (${nota.slice(0, 120)})` : ''}` });
        res.json(toClient(await PurchaseRequest.findById(doc._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};

/** PATCH /:id/forecast — o almoxarife atualiza a previsão de chegada (ou o código de rastreio) de uma compra a caminho. */
exports.setForecast = async (req, res, next) => {
    try {
        const doc = await PurchaseRequest.findById(req.params.id);
        if (!doc) throw erro(404, 'Solicitação não encontrada.');
        if (doc.status !== 'Comprada') throw erro(400, 'Só dá para mudar a previsão de uma compra que já foi feita e ainda não chegou.');
        const b = req.body;
        const mudancas = [];
        if (b.expectedArrival) {
            const d = new Date(`${String(b.expectedArrival).slice(0, 10)}T12:00:00Z`);
            if (Number.isNaN(d.getTime())) throw erro(400, 'Data inválida.');
            doc.expectedArrival = d; mudancas.push(`nova previsão ${d.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}`);
        }
        if (typeof b.trackingCode === 'string' && b.trackingCode.trim() !== doc.trackingCode) { doc.trackingCode = b.trackingCode.trim().slice(0, 80); mudancas.push(`rastreio ${doc.trackingCode || 'removido'}`); }
        if (!mudancas.length) throw erro(400, 'Nada para atualizar.');
        if (b.note) mudancas.push(String(b.note).trim());
        registrar(doc, req, doc.status, mudancas.join(' · '), 'previsao');
        await doc.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'solicitação de compra', entidadeId: doc._id, descricao: `${doc.number}: ${mudancas.join(' · ').slice(0, 200)}` });
        res.json(toClient(await PurchaseRequest.findById(doc._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};
