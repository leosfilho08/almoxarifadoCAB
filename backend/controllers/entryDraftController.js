const EntryDraft = require('../models/EntryDraft');
const toClient = require('../utils/toClient');

const POPULATE = [
    { path: 'supplierId', select: 'name tradeName' },
    { path: 'items.productId', select: 'name unit price' },
    { path: 'createdBy', select: 'name' },
    { path: 'updatedBy', select: 'name' },
];
const MAX_ITENS = 500;

/** Só os campos do rascunho (o validador não descarta o resto). */
const limpar = (b = {}) => ({
    invoiceNumber: String(b.invoiceNumber || '').slice(0, 60),
    supplierId: b.supplierId || undefined,
    issueDate: String(b.issueDate || '').slice(0, 10),
    notes: String(b.notes || '').slice(0, 1000),
    discount: Math.max(0, Number(b.discount) || 0),
    documentTotal: b.documentTotal === '' || b.documentTotal == null ? undefined : Math.max(0, Number(b.documentTotal) || 0),
    accessKey: String(b.accessKey || '').replace(/\D/g, '').slice(0, 44),
    documentType: ['NF-e', 'NFC-e', 'Cupom', 'Manual'].includes(b.documentType) ? b.documentType : 'Manual',
    ...(b.compraRapida === true ? { compraRapida: true } : {}),
    items: (b.items || []).slice(0, MAX_ITENS).map((i) => ({
        productId: i.productId, quantity: Math.max(0, Number(i.quantity) || 0), price: Math.max(0, Number(i.price) || 0), unitType: i.unitType === 'fraction' ? 'fraction' : 'pack',
        ...(/^[a-f0-9]{24}$/i.test(String(i.storageLocationId || '')) ? { storageLocationId: i.storageLocationId } : {}),
        ...(i.destino === 'consumo' ? { destino: 'consumo' } : {}),
    })),
    ...((b.compraRapida === true || (b.items || []).some((i) => i.destino === 'consumo')) ? {consumo: {
        sectorId: /^[a-f0-9]{24}$/i.test(String(b.consumo?.sectorId || '')) ? b.consumo.sectorId : undefined,
        responsavel: String(b.consumo?.responsavel || '').slice(0, 120), motivo: String(b.consumo?.motivo || '').slice(0, 300), data: String(b.consumo?.data || '').slice(0, 10),
    }, } : {}),
});

/** Um rascunho sem nada preenchido não vale guardar. */
const vazio = (d) => !d.items.length && !d.invoiceNumber && !d.supplierId && !d.notes && !d.accessKey && d.documentTotal == null && !d.discount;

const wrap = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (e) { next(e); } };
const completo = async (id) => toClient(await EntryDraft.findById(id).populate(POPULATE).lean());

module.exports = {
    getAll: wrap(async (req, res) => {
        res.json(toClient(await EntryDraft.find({}).populate(POPULATE).sort({ updatedAt: -1 }).lean()));
    }),
    getById: wrap(async (req, res) => {
        const d = await EntryDraft.findById(req.params.id).populate(POPULATE).lean();
        if (!d) return res.status(404).json({ message: 'Rascunho não encontrado (talvez já tenha sido concluído ou excluído).' });
        res.json(toClient(d));
    }),
    create: wrap(async (req, res) => {
        const dados = limpar(req.body);
        if (vazio(dados)) return res.status(204).end();   // nada a guardar
        const d = await EntryDraft.create({ ...dados, createdBy: req.user.id, updatedBy: req.user.id });
        res.status(201).json(await completo(d._id));
    }),
    update: wrap(async (req, res) => {
        const d = await EntryDraft.findById(req.params.id);
        if (!d) return res.status(404).json({ message: 'Rascunho não encontrado (talvez já tenha sido concluído ou excluído).' });
        const dados = limpar(req.body);
        if (vazio(dados)) { await d.deleteOne(); return res.status(204).end(); }
        d.set({ ...dados, updatedBy: req.user.id });
        if (!dados.supplierId) d.supplierId = undefined;
        await d.save();
        res.json(await completo(d._id));
    }),
    remove: wrap(async (req, res) => {
        await EntryDraft.findByIdAndDelete(req.params.id);   // idempotente: apagar o que não existe não é erro
        res.json({ ok: true });
    }),
};
module.exports.limpar = limpar;
module.exports.vazio = vazio;
