const mongoose = require('mongoose');
const PatrimonyInventory = require('../models/PatrimonyInventory');
const Patrimony = require('../models/Patrimony');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const toClient = require('../utils/toClient');
const hist = require('../utils/patrimonyHistory');
const { registrarAuditoria } = require('../utils/audit');
const { contagens, extrairTombamento } = require('../utils/inventoryCounts');

const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;
const escapar = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const quem = (req) => req.user?.name || req.user?.username || '';

const resumo = (inv) => ({
    id: String(inv._id), locationId: String(inv.locationId), locationName: inv.locationName, status: inv.status,
    startedByName: inv.startedByName, createdAt: inv.createdAt, closedAt: inv.closedAt || null, counts: contagens(inv),
});
const completo = (doc) => {
    const inv = doc.toObject ? doc.toObject() : doc;      // objetos simples: toClient não lê subdocumentos do Mongoose
    return {
        ...resumo(inv),
        items: [...inv.items].sort((a, b) => String(a.tagNumber).localeCompare(String(b.tagNumber), 'pt-BR', { numeric: true })).map((i) => ({ ...toClient(i), patrimonyId: String(i.patrimonyId) })),
        unknown: toClient(inv.unknown || []),
    };
};
const carregarAberta = async (id) => {
    if (!ehId(id)) throw erro(404, 'Conferência não encontrada.');
    const inv = await PatrimonyInventory.findById(id);
    if (!inv) throw erro(404, 'Conferência não encontrada.');
    if (inv.status !== 'Aberta') throw erro(409, `Esta conferência já está ${inv.status.toLowerCase()}.`);
    return inv;
};

/** GET / — lista (sem os itens). */
exports.list = async (req, res, next) => {
    try { res.json((await PatrimonyInventory.find({}).sort({ createdAt: -1 }).limit(200).lean()).map(resumo)); } catch (e) { next(e); }
};

/** POST / { locationId } — abre a conferência de uma sala com a lista do que deveria estar lá. */
exports.create = async (req, res, next) => {
    try {
        const { locationId } = req.body || {};
        if (!ehId(locationId)) throw erro(400, 'Escolha a sala.');
        const sala = await PatrimonyLocation.findById(locationId).lean();
        if (!sala) throw erro(404, 'Sala não encontrada.');
        const aberta = await PatrimonyInventory.findOne({ locationId, status: 'Aberta' }).lean();
        if (aberta) throw Object.assign(erro(409, `Já existe uma conferência aberta para ${sala.name}. Continue a que já está aberta.`), { inventoryId: String(aberta._id) });
        const bens = await Patrimony.find({ location: locationId, isActive: { $ne: false }, status: { $ne: 'Baixado' } }).lean();
        const inv = await PatrimonyInventory.create({
            locationId, locationName: sala.name, startedBy: req.user.id, startedByName: quem(req),
            items: bens.map((b) => ({ patrimonyId: b._id, tagNumber: b.tagNumber, name: b.name, classification: b.classification || '', status: b.status, expected: true })),
        });
        registrarAuditoria(req, { acao: 'criar', entidade: 'inventário patrimonial', entidadeId: inv._id, descricao: `Abriu a conferência da sala "${sala.name}" (${bens.length} bem(ns) esperados)` });
        res.status(201).json(completo(inv));
    } catch (e) {
        if (e.inventoryId) return res.status(409).json({ message: e.message, inventoryId: e.inventoryId });
        next(e);
    }
};

/** GET /:id */
exports.get = async (req, res, next) => {
    try {
        if (!ehId(req.params.id)) throw erro(404, 'Conferência não encontrada.');
        const inv = await PatrimonyInventory.findById(req.params.id);
        if (!inv) throw erro(404, 'Conferência não encontrada.');
        res.json(completo(inv));
    } catch (e) { next(e); }
};

/**
 * POST /:id/scan { code } — registra a leitura de uma plaqueta.
 * Resultados: encontrado | repetido | fora_do_lugar | desconhecido.
 */
exports.scan = async (req, res, next) => {
    try {
        const inv = await carregarAberta(req.params.id);
        const tag = extrairTombamento(req.body?.code);
        if (!tag) throw erro(400, 'Código vazio.');
        const bem = await Patrimony.findOne({ tagNumber: new RegExp(`^${escapar(tag)}$`, 'i'), isActive: { $ne: false } }).populate('sector', 'name').populate('location', 'name').lean();
        let resultado; let item = null;
        if (!bem) {
            if (!inv.unknown.some((u) => u.tag.toLowerCase() === tag.toLowerCase())) inv.unknown.push({ tag, byName: quem(req) });
            resultado = 'desconhecido';
        } else {
            item = inv.items.find((i) => String(i.patrimonyId) === String(bem._id));
            if (item) {
                if (item.found) resultado = 'repetido';
                else { item.found = true; item.foundAt = new Date(); item.foundByName = quem(req); resultado = item.expected ? 'encontrado' : 'fora_do_lugar'; }
            } else {
                inv.items.push({
                    patrimonyId: bem._id, tagNumber: bem.tagNumber, name: bem.name, classification: bem.classification || '', status: bem.status,
                    expected: false, found: true, foundAt: new Date(), foundByName: quem(req),
                    fromLocationName: bem.location?.name || 'sem local', fromSectorName: bem.sector?.name || '',
                });
                item = inv.items[inv.items.length - 1];
                resultado = 'fora_do_lugar';
            }
        }
        await inv.save();
        res.json({ resultado, tag, item: item ? { ...toClient(item.toObject ? item.toObject() : item), patrimonyId: String(item.patrimonyId) } : null, counts: contagens(inv) });
    } catch (e) { next(e); }
};

/** POST /:id/mark { patrimonyId, found } — marca/desmarca à mão um bem esperado (plaqueta ilegível ou sem QR). */
exports.mark = async (req, res, next) => {
    try {
        const inv = await carregarAberta(req.params.id);
        const item = inv.items.find((i) => String(i.patrimonyId) === String(req.body?.patrimonyId));
        if (!item) throw erro(404, 'Este bem não está na lista da conferência.');
        const achado = !!req.body?.found;
        item.found = achado; item.foundAt = achado ? new Date() : undefined; item.foundByName = achado ? quem(req) : '';
        // um bem "fora do lugar" desmarcado sai da lista (nunca esteve esperado)
        if (!achado && !item.expected) inv.items = inv.items.filter((i) => String(i.patrimonyId) !== String(item.patrimonyId));
        await inv.save();
        res.json({ counts: contagens(inv) });
    } catch (e) { next(e); }
};

/** POST /:id/unknown/remove { tag } — descarta uma leitura desconhecida (foi engano). */
exports.removeUnknown = async (req, res, next) => {
    try {
        const inv = await carregarAberta(req.params.id);
        inv.unknown = inv.unknown.filter((u) => u.tag !== req.body?.tag);
        await inv.save();
        res.json({ counts: contagens(inv) });
    } catch (e) { next(e); }
};

/**
 * POST /:id/finish { mover: [patrimonyId] } — conclui a conferência.
 *  • encontrados: gravam "conferido" (e atualizam a data da última conferência do bem);
 *  • fora do lugar: se estiver em "mover", o local do bem passa a ser esta sala; senão fica como está;
 *  • faltantes: ficam registrados como "não localizados" no histórico do bem.
 */
exports.finish = async (req, res, next) => {
    try {
        await carregarAberta(req.params.id);
        const mover = new Set((Array.isArray(req.body?.mover) ? req.body.mover : []).map(String));
        // "reivindica" a conclusão de forma atômica: duas conclusões simultâneas não duplicam o histórico
        const inv = await PatrimonyInventory.findOneAndUpdate({ _id: req.params.id, status: 'Aberta' }, { $set: { status: 'Concluída', closedAt: new Date() } }, { returnDocument: 'after' });
        if (!inv) throw erro(409, 'Esta conferência acabou de ser concluída por outra pessoa.');
        const agora = new Date();
        const ref = { refModel: 'PatrimonyInventory', refId: inv._id };
        const sala = inv.locationName;
        for (const item of inv.items) {
            if (!item.found) { item.resolution = 'nao_localizado'; await hist.registrarEvento(req, item.patrimonyId, { type: 'inventario', description: `Não localizado na conferência da sala ${sala}`, tagNumber: item.tagNumber, ...ref }); continue; }
            await Patrimony.updateOne({ _id: item.patrimonyId }, { $set: { lastCheckedAt: agora } });
            if (item.expected) { item.resolution = 'ok'; await hist.registrarEvento(req, item.patrimonyId, { type: 'inventario', description: `Conferido na sala ${sala}`, tagNumber: item.tagNumber, ...ref }); continue; }
            if (mover.has(String(item.patrimonyId))) {
                const antes = await hist.fotografar(item.patrimonyId);
                await Patrimony.updateOne({ _id: item.patrimonyId }, { $set: { location: inv.locationId } });
                item.resolution = 'movido';
                await hist.registrarEvento(req, item.patrimonyId, { type: 'inventario', description: `Encontrado na sala ${sala} (cadastro dizia: ${item.fromLocationName || 'sem local'}) — local atualizado para ${sala}`, changes: { local: { de: antes?.location?.name || '', para: sala } }, tagNumber: item.tagNumber, ...ref });
            } else {
                item.resolution = 'mantido';
                await hist.registrarEvento(req, item.patrimonyId, { type: 'inventario', description: `Encontrado na sala ${sala}, mas o cadastro diz ${item.fromLocationName || 'sem local'} — local não alterado`, tagNumber: item.tagNumber, ...ref });
            }
        }
        await inv.save();
        const c = contagens(inv);
        registrarAuditoria(req, { acao: 'alterar', entidade: 'inventário patrimonial', entidadeId: inv._id, descricao: `Concluiu a conferência da sala "${sala}": ${c.encontrados}/${c.esperados} encontrados, ${c.faltam} faltando, ${c.foraDoLugar} fora do lugar, ${c.desconhecidos} desconhecidos` });
        res.json(completo(inv));
    } catch (e) { next(e); }
};

/** POST /:id/cancel */
exports.cancel = async (req, res, next) => {
    try {
        const inv = await PatrimonyInventory.findOneAndUpdate({ _id: ehId(req.params.id) ? req.params.id : null, status: 'Aberta' }, { $set: { status: 'Cancelada', closedAt: new Date() } }, { returnDocument: 'after' });
        if (!inv) throw erro(404, 'Conferência não encontrada ou já encerrada.');
        registrarAuditoria(req, { acao: 'alterar', entidade: 'inventário patrimonial', entidadeId: inv._id, descricao: `Cancelou a conferência da sala "${inv.locationName}"` });
        res.json(resumo(inv));
    } catch (e) { next(e); }
};
