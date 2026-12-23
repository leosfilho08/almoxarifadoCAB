const mongoose = require('mongoose');
const EquipmentLoan = require('../models/EquipmentLoan');
const Patrimony = require('../models/Patrimony');
const toClient = require('../utils/toClient');
const hist = require('../utils/patrimonyHistory');
const { criarNumerado } = require('../utils/numeracao');
const { fimDoDia } = require('../utils/emprestimos');
const { registrarAuditoria } = require('../utils/audit');

const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;
const texto = (v, max = 120) => String(v || '').trim().slice(0, max);
const br = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Recife' });
const saida = (doc) => toClient(doc.toObject ? doc.toObject() : doc);

const prazo = (valor) => {
    const d = fimDoDia(valor);
    if (!d || d < new Date()) throw Object.assign(new Error('Informe uma data de devolução de hoje em diante.'), { statusCode: 400 });
    return d;
};

/** GET /equipment-loans — em aberto primeiro (pelo prazo), depois os últimos devolvidos. */
exports.list = async (req, res, next) => {
    try {
        const abertos = await EquipmentLoan.find({ open: true }).sort({ dueAt: 1 }).lean();
        const devolvidos = await EquipmentLoan.find({ open: false }).sort({ returnedAt: -1 }).limit(300).select('-signature').lean();
        res.json(toClient([...abertos, ...devolvidos]));
    } catch (e) { next(e); }
};

/** POST /equipment-loans — empresta um ou mais bens para a mesma pessoa. */
exports.create = async (req, res, next) => {
    try {
        const ids = [...new Set((Array.isArray(req.body?.patrimonyIds) ? req.body.patrimonyIds : []).map(String))].filter(ehId);
        if (!ids.length) return res.status(400).json({ message: 'Escolha o equipamento.' });
        if (ids.length > 30) return res.status(400).json({ message: 'Empreste no máximo 30 bens por vez.' });
        const borrowerName = texto(req.body.borrowerName);
        if (borrowerName.length < 3) return res.status(400).json({ message: 'Informe quem está levando.' });
        const dueAt = prazo(req.body.dueAt);
        const signature = String(req.body.signature || '');
        if (signature && (!/^data:image\/png;base64,/.test(signature) || signature.length > 200000)) return res.status(400).json({ message: 'Assinatura inválida. Limpe o quadro e assine de novo.' });

        // Confere TODOS antes de gravar o primeiro
        const bens = await Patrimony.find({ _id: { $in: ids }, isActive: { $ne: false } }).select('tagNumber name status').lean();
        if (bens.length !== ids.length) return res.status(404).json({ message: 'Um dos bens não foi encontrado.' });
        const parado = bens.find((b) => b.status !== 'Ativo');
        if (parado) return res.status(400).json({ message: `${parado.tagNumber} ${parado.name} está como "${parado.status}" e não pode ser emprestado.` });
        const jaFora = await EquipmentLoan.findOne({ open: true, patrimonyId: { $in: ids } }).lean();
        if (jaFora) return res.status(409).json({ message: `${jaFora.tagNumber} ${jaFora.name} já está emprestado para ${jaFora.borrowerName} (${jaFora.number}).` });

        const criados = [];
        for (const b of bens) {
            let doc;
            try {
                doc = await criarNumerado(EquipmentLoan, 'EMP', {
                    patrimonyId: b._id, tagNumber: b.tagNumber, name: b.name, borrowerName, borrowerContact: texto(req.body.borrowerContact),
                    purpose: texto(req.body.purpose, 200), dueAt, signature, lentBy: req.user.id, lentByName: req.user.name || '',
                });
            } catch (e) {
                if (e.code === 11000) return res.status(409).json({ message: `${b.tagNumber} ${b.name} acabou de ser emprestado por outra pessoa.` });
                throw e;
            }
            criados.push(doc);
            await hist.registrarEvento(req, b._id, { type: 'emprestimo', description: `Emprestado para ${borrowerName} até ${br(dueAt)} (${doc.number})`, refModel: 'EquipmentLoan', refId: String(doc._id), tagNumber: b.tagNumber });
        }
        registrarAuditoria(req, { acao: 'criar', entidade: 'empréstimo', entidadeId: criados[0]._id, descricao: `Emprestou ${criados.length} bem(ns) para ${borrowerName} até ${br(dueAt)}` });
        res.status(201).json(criados.map(saida));
    } catch (e) { next(e); }
};

const aberto = async (req, res) => {
    const doc = ehId(req.params.id) ? await EquipmentLoan.findById(req.params.id) : null;
    if (!doc) { res.status(404).json({ message: 'Empréstimo não encontrado.' }); return null; }
    if (!doc.open) { res.status(400).json({ message: 'Este empréstimo já foi devolvido.' }); return null; }
    return doc;
};

/** POST /equipment-loans/:id/return */
exports.giveBack = async (req, res, next) => {
    try {
        const doc = await aberto(req, res);
        if (!doc) return;
        doc.open = false;
        doc.returnedAt = new Date();
        doc.returnedByName = req.user.name || '';
        doc.returnNotes = texto(req.body?.notes, 300);
        await doc.save();
        await hist.registrarEvento(req, doc.patrimonyId, { type: 'emprestimo', description: `Devolvido por ${doc.borrowerName} (${doc.number})${doc.returnNotes ? ` — ${doc.returnNotes}` : ''}`, refModel: 'EquipmentLoan', refId: String(doc._id), tagNumber: doc.tagNumber });
        registrarAuditoria(req, { acao: 'devolucao', entidade: 'empréstimo', entidadeId: doc._id, descricao: `Recebeu de volta ${doc.tagNumber} ${doc.name} (${doc.number})` });
        res.json(saida(doc));
    } catch (e) { next(e); }
};

/** POST /equipment-loans/:id/renew — novo prazo, guardando o anterior. */
exports.renew = async (req, res, next) => {
    try {
        const doc = await aberto(req, res);
        if (!doc) return;
        const dueAt = prazo(req.body?.dueAt);
        doc.renewals.push({ from: doc.dueAt, to: dueAt, at: new Date(), byName: req.user.name || '' });
        doc.dueAt = dueAt;
        await doc.save();
        registrarAuditoria(req, { acao: 'alterar', entidade: 'empréstimo', entidadeId: doc._id, descricao: `Renovou ${doc.number} até ${br(dueAt)}` });
        res.json(saida(doc));
    } catch (e) { next(e); }
};
