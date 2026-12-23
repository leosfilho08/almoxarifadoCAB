const mongoose = require('mongoose');
const PatrimonyTerm = require('../models/PatrimonyTerm');
const Patrimony = require('../models/Patrimony');
const PatrimonyResponsible = require('../models/PatrimonyResponsible');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const toClient = require('../utils/toClient');
const hist = require('../utils/patrimonyHistory');
const { criarNumerado } = require('../utils/numeracao');
const { registrarAuditoria } = require('../utils/audit');

const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;
const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });

const DECLARACAO = 'Declaro que recebi os bens relacionados neste termo, pertencentes ao Colégio Americano Batista, e me comprometo a zelar pela sua guarda e conservação, a usá-los somente a serviço do colégio e a comunicar imediatamente qualquer dano, extravio ou mudança de lugar.';

/** Bens que hoje estão com a pessoa ou na sala (baixados não entram). */
const bensDoTitular = (t) => {
    const filtro = { status: { $ne: 'Baixado' }, isActive: { $ne: false } };
    if (t.type === 'responsavel') filtro.responsible = t.responsibleId;
    else { filtro.sector = t.sectorId; if (t.locationId) filtro.location = t.locationId; }
    return Patrimony.find(filtro).select('tagNumber name quantity status').sort({ tagNumber: 1 }).lean();
};

const chaveTitular = (t) => (t.type === 'responsavel' ? `r:${t.responsibleId}` : `s:${t.sectorId}:${t.locationId || ''}`);

/** O que mudou desde a assinatura: bens que chegaram e bens que saíram. */
const diferenca = (itens, atuais) => {
    const antes = new Set(itens.map((i) => String(i.patrimonyId)));
    const agora = new Set(atuais.map((b) => String(b._id)));
    return { entraram: atuais.filter((b) => !antes.has(String(b._id))).length, sairam: itens.filter((i) => !agora.has(String(i.patrimonyId))).length };
};

const titular = async (body) => {
    if (body.type === 'responsavel') {
        if (!ehId(body.responsibleId)) throw erro(400, 'Escolha o responsável.');
        const r = await PatrimonyResponsible.findById(body.responsibleId).select('name').lean();
        if (!r) throw erro(404, 'Responsável não encontrado.');
        return { type: 'responsavel', responsibleId: body.responsibleId, holderName: r.name };
    }
    if (body.type === 'sala') {
        if (!ehId(body.sectorId)) throw erro(400, 'Escolha o setor.');
        const setor = await PatrimonySector.findById(body.sectorId).select('name').lean();
        if (!setor) throw erro(404, 'Setor não encontrado.');
        let local = null;
        if (body.locationId) {
            local = ehId(body.locationId) ? await PatrimonyLocation.findById(body.locationId).select('name').lean() : null;
            if (!local) throw erro(404, 'Local não encontrado.');
        }
        return { type: 'sala', sectorId: body.sectorId, locationId: local ? body.locationId : undefined, holderName: [setor.name, local?.name].filter(Boolean).join(' / ') };
    }
    throw erro(400, 'Informe se o termo é de um responsável ou de uma sala.');
};

const assinatura = (body, req) => {
    const signature = String(body.signature || '');
    if (!signature) return null;
    if (!/^data:image\/png;base64,/.test(signature) || signature.length > 200000) throw erro(400, 'Assinatura inválida. Limpe o quadro e assine de novo.');
    const signerName = String(body.signerName || '').trim();
    if (signerName.length < 3) throw erro(400, 'Escreva o nome de quem está assinando.');
    return { signature, signerName: signerName.slice(0, 120), signedAt: new Date(), signedIp: req.ip || '' };
};

const historico = (req, termo, descricao) => Promise.all(termo.items.map((i) => hist.registrarEvento(req, i.patrimonyId, {
    type: 'responsavel', description: descricao, refModel: 'PatrimonyTerm', refId: String(termo._id), tagNumber: i.tagNumber,
})));

/** GET /patrimony-terms — lista (sem a imagem das assinaturas) já comparando com os bens de hoje. */
exports.list = async (req, res, next) => {
    try {
        const docs = await PatrimonyTerm.find().sort({ createdAt: -1 }).limit(500).select('-signature').lean();
        const cache = new Map();
        for (const d of docs) {
            if (d.closedAt) continue;
            const k = chaveTitular(d);
            if (!cache.has(k)) cache.set(k, await bensDoTitular(d));
            d.changes = diferenca(d.items, cache.get(k));
        }
        res.json(toClient(docs));
    } catch (e) { next(e); }
};

/** GET /patrimony-terms/:id — termo completo, com a assinatura (para imprimir). */
exports.get = async (req, res, next) => {
    try {
        const doc = ehId(req.params.id) ? await PatrimonyTerm.findById(req.params.id).lean() : null;
        if (!doc) return res.status(404).json({ message: 'Termo não encontrado.' });
        res.json(toClient(doc));
    } catch (e) { next(e); }
};

/** POST /patrimony-terms — gera o termo com os bens de hoje; assinatura na tela é opcional (pode assinar depois). */
exports.create = async (req, res, next) => {
    try {
        const t = await titular(req.body || {});
        const bens = await bensDoTitular(t);
        if (!bens.length) return res.status(400).json({ message: 'Não há bens ativos para esse termo.' });
        const assinado = assinatura(req.body, req);

        const termo = await criarNumerado(PatrimonyTerm, 'TR', {
            ...t, ...(assinado || {}), declaration: DECLARACAO,
            items: bens.map((b) => ({ patrimonyId: b._id, tagNumber: b.tagNumber, name: b.name, quantity: b.quantity || 1, status: b.status })),
            createdBy: req.user.id, createdByName: req.user.name || '',
        });
        // O termo novo substitui o anterior do mesmo titular
        const anterior = t.type === 'responsavel' ? { responsibleId: t.responsibleId } : { sectorId: t.sectorId, locationId: t.locationId || null };
        await PatrimonyTerm.updateMany({ _id: { $ne: termo._id }, type: t.type, closedAt: null, ...anterior }, { $set: { closedAt: new Date(), closedReason: `Substituído pelo termo ${termo.number}` } });

        await historico(req, termo, `Termo ${termo.number} ${assinado ? `assinado por ${assinado.signerName}` : 'gerado, aguardando assinatura'} (${t.holderName})`);
        registrarAuditoria(req, { acao: 'criar', entidade: 'termo de responsabilidade', entidadeId: termo._id, descricao: `Gerou o termo ${termo.number} de ${t.holderName} (${termo.items.length} bem(ns))` });
        res.status(201).json(toClient(termo.toObject ? termo.toObject() : termo));
    } catch (e) { next(e); }
};

/** POST /patrimony-terms/:id/sign — assina um termo que ficou pendente. */
exports.sign = async (req, res, next) => {
    try {
        const assinado = assinatura(req.body || {}, req);
        if (!assinado) return res.status(400).json({ message: 'Assine no quadro antes de confirmar.' });
        const doc = ehId(req.params.id) ? await PatrimonyTerm.findById(req.params.id) : null;
        if (!doc) return res.status(404).json({ message: 'Termo não encontrado.' });
        if (doc.signedAt) return res.status(400).json({ message: 'Este termo já foi assinado.' });
        if (doc.closedAt) return res.status(400).json({ message: 'Este termo foi encerrado. Gere um novo.' });
        Object.assign(doc, assinado);
        await doc.save();
        await historico(req, doc, `Termo ${doc.number} assinado por ${assinado.signerName}`);
        registrarAuditoria(req, { acao: 'assinar', entidade: 'termo de responsabilidade', entidadeId: doc._id, descricao: `Termo ${doc.number} assinado por ${assinado.signerName}` });
        res.json(toClient(doc.toObject ? doc.toObject() : doc));
    } catch (e) { next(e); }
};

/** POST /patrimony-terms/:id/close — encerra (a pessoa saiu, devolveu os bens...). Nada é apagado. */
exports.close = async (req, res, next) => {
    try {
        const motivo = String(req.body?.reason || '').trim().slice(0, 200);
        if (motivo.length < 3) return res.status(400).json({ message: 'Informe o motivo do encerramento.' });
        const doc = ehId(req.params.id) ? await PatrimonyTerm.findById(req.params.id) : null;
        if (!doc) return res.status(404).json({ message: 'Termo não encontrado.' });
        if (doc.closedAt) return res.status(400).json({ message: 'Este termo já estava encerrado.' });
        doc.closedAt = new Date();
        doc.closedReason = motivo;
        await doc.save();
        registrarAuditoria(req, { acao: 'encerrar', entidade: 'termo de responsabilidade', entidadeId: doc._id, descricao: `Encerrou o termo ${doc.number}: ${motivo}` });
        res.json(toClient(doc.toObject ? doc.toObject() : doc));
    } catch (e) { next(e); }
};

module.exports.diferenca = diferenca;
