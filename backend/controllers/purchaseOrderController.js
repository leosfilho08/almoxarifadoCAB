const PurchaseOrder = require('../models/PurchaseOrder');
const ProductEntry = require('../models/ProductEntry');
const Product = require('../models/Product');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { compararPedidoNota, statusPeloRecebido, quantosCasam } = require('../utils/purchaseOrderReconcile');

const POPULATE = [
    { path: 'supplierId', select: 'name tradeName cnpj email phone contactPerson' },
    { path: 'items.productId', select: 'name unit fractionUnit unitsPerPack' },
    { path: 'createdBy', select: 'name username' },
];
const round = (n) => Math.round(n * 100) / 100;
const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const EDITAVEL = ['Rascunho', 'Enviado'];

/** Aceita só os campos do pedido (o validador não descarta o resto). */
const limpar = (b = {}) => ({
    supplierId: b.supplierId,
    items: (b.items || []).map((i) => ({ productId: i.productId, quantity: Number(i.quantity), price: Number(i.price) || 0 })),
    notes: String(b.notes || '').slice(0, 1000),
    expectedDate: b.expectedDate || undefined,
});

const proximoNumero = async () => {
    const ano = new Date().getFullYear();
    const n = await PurchaseOrder.countDocuments({ number: new RegExp(`^PC-${ano}-`) });
    return `PC-${ano}-${String(n + 1).padStart(4, '0')}`;
};

const carregar = async (id) => {
    const po = await PurchaseOrder.findById(id);
    if (!po) throw erro(404, 'Pedido de compra não encontrado.');
    return po;
};

const comTotais = (po) => ({
    ...po,
    total: round((po.items || []).reduce((s, i) => s + i.quantity * (i.price || 0), 0)),
    itensRecebidos: (po.items || []).filter((i) => (i.receivedQuantity || 0) >= i.quantity).length,
});

/** Recalcula recebido e status a partir das notas ligadas (idempotente: serve para ligar e desligar). */
const recalcular = async (po) => {
    const { cmp, notas } = await calcularConciliacao(po);
    po.items.forEach((it) => { it.receivedQuantity = cmp.linhas.find((l) => l.productId === String(it.productId))?.recebido || 0; });
    po.status = statusPeloRecebido(po.status, cmp.linhas);
    po.receivedAt = po.status === 'Recebido' ? (po.receivedAt || new Date()) : undefined;
    await po.save();
    return { cmp, notas };
};

const wrap = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (e) { next(e); } };

module.exports = {
    getAll: wrap(async (req, res) => {
        const f = {};
        if (req.query.status) f.status = { $in: String(req.query.status).split(',') };
        if (req.query.supplierId) f.supplierId = req.query.supplierId;
        const lista = await PurchaseOrder.find(f).populate(POPULATE).sort({ createdAt: -1 }).lean();
        res.json(toClient(lista.map(comTotais)));
    }),

    getById: wrap(async (req, res) => {
        const po = await PurchaseOrder.findById(req.params.id).populate(POPULATE).lean();
        if (!po) throw erro(404, 'Pedido de compra não encontrado.');
        res.json(toClient(comTotais(po)));
    }),

    create: wrap(async (req, res) => {
        const d = limpar(req.body);
        for (let t = 0; t < 5; t++) {
            try {
                const po = await PurchaseOrder.create({ ...d, number: await proximoNumero(), createdBy: req.user.id });
                registrarAuditoria(req, { acao: 'criar', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Criou o pedido de compra ${po.number} (${d.items.length} item(ns))` });
                const cheio = await PurchaseOrder.findById(po._id).populate(POPULATE).lean();
                return res.status(201).json(toClient(comTotais(cheio)));
            } catch (e) { if (e.code !== 11000 || t === 4) throw e; }   // número repetido por corrida: tenta o próximo
        }
    }),

    update: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        if (!EDITAVEL.includes(po.status)) throw erro(409, `Pedido ${po.status.toLowerCase()} não pode mais ser editado.`);
        if (po.entryIds.length) throw erro(409, 'Este pedido já tem nota conciliada. Desfaça a conciliação para editar.');
        const d = limpar(req.body);
        po.set({ items: d.items, notes: d.notes, expectedDate: d.expectedDate });
        if (po.status === 'Rascunho' && d.supplierId) po.supplierId = d.supplierId;
        await po.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Editou o pedido de compra ${po.number}` });
        res.json(toClient(comTotais(await PurchaseOrder.findById(po._id).populate(POPULATE).lean())));
    }),

    setStatus: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        const novo = req.body.status;
        const ok = {
            Enviado: po.status === 'Rascunho',
            Rascunho: (po.status === 'Enviado' && !po.entryIds.length) || po.status === 'Cancelado',
            Cancelado: ['Rascunho', 'Enviado', 'Parcial'].includes(po.status),
        }[novo];
        if (!ok) throw erro(409, `Não dá para passar de ${po.status} para ${novo}.`);
        po.status = novo;
        if (novo === 'Enviado') po.sentAt = new Date();
        await po.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Pedido ${po.number}: ${novo}` });
        res.json(toClient(comTotais(await PurchaseOrder.findById(po._id).populate(POPULATE).lean())));
    }),

    remove: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        if (!['Rascunho', 'Cancelado'].includes(po.status)) throw erro(409, 'Só rascunho ou cancelado pode ser excluído. Cancele o pedido primeiro.');
        await po.deleteOne();
        registrarAuditoria(req, { acao: 'excluir', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Excluiu o pedido de compra ${po.number}` });
        res.json({ ok: true });
    }),

    /** Tela de conciliação: pedido × notas ligadas, mais as notas do fornecedor que ainda podem ser ligadas. */
    comparison: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        const { cmp, notas } = await calcularConciliacao(po);
        const usadas = await PurchaseOrder.distinct('entryIds');
        const desde = new Date(po.createdAt.getTime() - 7 * 86400000);
        const candidatas = await ProductEntry.find({ supplierId: po.supplierId, issueDate: { $gte: desde }, _id: { $nin: usadas } })
            .select('invoiceNumber issueDate totalValue items').sort({ issueDate: -1 }).limit(30).lean();
        const pedidoObj = po.toObject();
        res.json(toClient({
            status: po.status,
            notas: notas.map((n) => ({ _id: n._id, invoiceNumber: n.invoiceNumber, issueDate: n.issueDate })),
            ...cmp,
            candidatas: candidatas.map((n) => ({ _id: n._id, invoiceNumber: n.invoiceNumber, issueDate: n.issueDate, totalValue: n.totalValue, casam: quantosCasam(pedidoObj, n), itens: n.items.length }))
                .filter((n) => n.casam > 0).sort((a, b) => b.casam - a.casam),
        }));
    }),

    reconcile: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        if (po.status === 'Rascunho' || po.status === 'Cancelado') throw erro(409, 'Envie o pedido antes de conciliar com uma nota.');
        const nota = await ProductEntry.findById(req.body.entryId).select('supplierId invoiceNumber');
        if (!nota) throw erro(404, 'Nota fiscal não encontrada.');
        if (String(nota.supplierId) !== String(po.supplierId)) throw erro(409, 'A nota é de outro fornecedor.');
        const emOutro = await PurchaseOrder.findOne({ entryIds: nota._id, _id: { $ne: po._id } }).select('number');
        if (emOutro) throw erro(409, `Esta nota já está conciliada com o pedido ${emOutro.number}.`);
        if (!po.entryIds.some((e) => String(e) === String(nota._id))) po.entryIds.push(nota._id);
        const { cmp } = await recalcular(po);
        registrarAuditoria(req, { acao: 'conciliar', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Pedido ${po.number} conciliado com a NF ${nota.invoiceNumber} → ${po.status}` });
        res.json(toClient({ status: po.status, ...cmp }));
    }),

    unreconcile: wrap(async (req, res) => {
        const po = await carregar(req.params.id);
        po.entryIds = po.entryIds.filter((e) => String(e) !== String(req.params.entryId));
        const { cmp } = await recalcular(po);
        registrarAuditoria(req, { acao: 'conciliar', entidade: 'pedido de compra', entidadeId: po._id, descricao: `Pedido ${po.number}: desfez a conciliação de uma nota → ${po.status}` });
        res.json(toClient({ status: po.status, ...cmp }));
    }),
};

/** Compara o pedido com as notas ligadas a ele (sem gravar nada). */
async function calcularConciliacao(po) {
    const notas = await ProductEntry.find({ _id: { $in: po.entryIds } }).select('items issueDate invoiceNumber').lean();
    const ids = [...new Set([...po.items.map((i) => String(i.productId)), ...notas.flatMap((n) => n.items.map((i) => String(i.productId)))])];
    const produtos = new Map((await Product.find({ _id: { $in: ids } }).select('name unit fractionUnit unitsPerPack').lean()).map((p) => [String(p._id), p]));
    const nomes = new Map([...produtos].map(([id, p]) => [id, p.name]));
    const cmp = compararPedidoNota({ items: po.items.map((i) => i.toObject()) }, notas, produtos, nomes);
    return { cmp, notas };
}
