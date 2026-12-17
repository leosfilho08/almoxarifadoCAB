const mongoose = require('mongoose');
const PatrimonyMaintenance = require('../models/PatrimonyMaintenance');
const { STATUS, ABERTOS } = PatrimonyMaintenance;
const Patrimony = require('../models/Patrimony');
const toClient = require('../utils/toClient');
const hist = require('../utils/patrimonyHistory');
const { registrarAuditoria } = require('../utils/audit');
const { can, PERMISSIONS } = require('../config/permissions');

const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;
const POPULATE = [{ path: 'patrimonyId', select: 'tagNumber name classification status sector location photo' }];

/** Mantém a situação do bem coerente com os chamados: com chamado aberto = Manutenção; sem nenhum, volta ao que era. */
const sincronizarSituacaoDoBem = async (req, patrimonyId, chamado) => {
    const bem = await Patrimony.findById(patrimonyId);
    if (!bem || bem.status === 'Baixado') return;
    const abertos = await PatrimonyMaintenance.countDocuments({ patrimonyId, status: { $in: ABERTOS } });
    let novo = bem.status;
    if (abertos > 0) novo = 'Manutenção';
    else if (bem.status === 'Manutenção') novo = ['Ativo', 'Inativo'].includes(chamado?.previousStatus) ? chamado.previousStatus : 'Ativo';
    if (novo !== bem.status) {
        const de = bem.status; bem.status = novo; await bem.save();
        await hist.registrarEvento(req, bem._id, { type: 'situacao', description: `Situação: ${de} → ${novo}`, changes: { situacao: { de, para: novo } }, refModel: 'PatrimonyMaintenance', refId: chamado?._id, tagNumber: bem.tagNumber });
    }
};

const podeNoBem = async (req, bem) => require('./patrimonyController').podeAcessarBem(req, bem);

/** GET /patrimony-maintenance — gestão: todos (filtros ?status= &patrimonyId=). */
exports.list = async (req, res, next) => {
    try {
        const filtro = {};
        if (req.query.status === 'abertos') filtro.status = { $in: ABERTOS };
        else if (STATUS.includes(req.query.status)) filtro.status = req.query.status;
        if (ehId(req.query.patrimonyId)) filtro.patrimonyId = req.query.patrimonyId;
        const docs = await PatrimonyMaintenance.find(filtro).sort({ createdAt: -1 }).limit(1000).populate(POPULATE).lean();
        res.json(toClient(docs));
    } catch (e) { next(e); }
};

/** GET /patrimony-maintenance/mine — chamados dos bens dos meus setores (ou que eu abri). */
exports.mine = async (req, res, next) => {
    try {
        const { setoresDoUsuario } = require('./patrimonyMovementController');
        const meus = await setoresDoUsuario(req.user);
        const ids = (await Patrimony.find({ sector: { $in: meus } }).select('_id').lean()).map((b) => b._id);
        const docs = await PatrimonyMaintenance.find({ $or: [{ patrimonyId: { $in: ids } }, { openedBy: req.user.id }] }).sort({ createdAt: -1 }).limit(300).populate(POPULATE).lean();
        res.json(toClient(docs));
    } catch (e) { next(e); }
};

/** POST /patrimony-maintenance — abre um chamado (gestão ou quem responde pelo setor do bem). */
exports.create = async (req, res, next) => {
    try {
        const { patrimonyId, problem, kind, provider, expectedDate } = req.body || {};
        if (!ehId(patrimonyId)) throw erro(400, 'Escolha o bem.');
        if (!String(problem || '').trim()) throw erro(400, 'Descreva o problema.');
        const bem = await Patrimony.findOne({ _id: patrimonyId, isActive: { $ne: false } });
        if (!bem) throw erro(404, 'Bem não encontrado.');
        if (bem.status === 'Baixado') throw erro(409, 'Este bem foi baixado.');
        if (!(await podeNoBem(req, bem))) throw erro(403, 'Este bem não pertence a um setor sob sua responsabilidade.');
        const gestao = can(req.user, PERMISSIONS.PATRIMONY_WRITE);
        const chamado = await PatrimonyMaintenance.create({
            patrimonyId: bem._id, tagNumber: bem.tagNumber, bemName: bem.name,
            problem: String(problem).trim().slice(0, 1000),
            kind: kind === 'Preventiva' ? 'Preventiva' : 'Corretiva',
            previousStatus: bem.status === 'Manutenção' ? 'Ativo' : bem.status,
            // só a gestão define prestador e prazo na abertura
            provider: gestao ? String(provider || '').trim().slice(0, 120) : '',
            expectedDate: gestao && expectedDate ? new Date(expectedDate) : undefined,
            openedBy: req.user.id, openedByName: req.user.name || req.user.username || '',
            updates: [{ text: 'Chamado aberto', status: 'Aberto', byId: req.user.id, byName: req.user.name || req.user.username || '' }],
        });
        await hist.registrarEvento(req, bem._id, { type: 'manutencao', description: `Chamado de manutenção aberto: ${chamado.problem.slice(0, 160)}`, refModel: 'PatrimonyMaintenance', refId: chamado._id, tagNumber: bem.tagNumber });
        await sincronizarSituacaoDoBem(req, bem._id, chamado);
        registrarAuditoria(req, { acao: 'criar', entidade: 'manutenção', entidadeId: chamado._id, descricao: `Abriu chamado de manutenção do bem ${bem.tagNumber}` });
        res.status(201).json(toClient(await PatrimonyMaintenance.findById(chamado._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};

/**
 * PUT /patrimony-maintenance/:id — gestão: andamento, prestador, prazo, custo, conclusão.
 * Um chamado Concluído/Cancelado não volta a ser editado (histórico confiável).
 */
exports.update = async (req, res, next) => {
    try {
        const chamado = await PatrimonyMaintenance.findById(req.params.id);
        if (!chamado) throw erro(404, 'Chamado não encontrado.');
        if (!ABERTOS.includes(chamado.status)) throw erro(409, `Este chamado já está ${chamado.status.toLowerCase()} e não pode ser alterado.`);
        const { status, provider, expectedDate, cost, resolution, text } = req.body || {};
        if (status !== undefined && !STATUS.includes(status)) throw erro(400, 'Situação inválida.');
        if (cost !== undefined && !(Number(cost) >= 0)) throw erro(400, 'Custo inválido.');
        if (status === 'Concluído' && !String(resolution ?? chamado.resolution).trim()) throw erro(400, 'Para concluir, descreva o que foi feito.');

        if (provider !== undefined) chamado.provider = String(provider).trim().slice(0, 120);
        if (expectedDate !== undefined) chamado.expectedDate = expectedDate ? new Date(expectedDate) : undefined;
        if (cost !== undefined) chamado.cost = Math.round(Number(cost) * 100) / 100;
        if (resolution !== undefined) chamado.resolution = String(resolution).trim().slice(0, 1000);
        const mudouStatus = status !== undefined && status !== chamado.status;
        if (mudouStatus) chamado.status = status;
        const fechou = !ABERTOS.includes(chamado.status);
        if (fechou) chamado.closedAt = new Date();
        if (mudouStatus || String(text || '').trim()) {
            chamado.updates.push({ text: String(text || '').trim().slice(0, 500) || (mudouStatus ? `Situação: ${status}` : ''), status: chamado.status, byId: req.user.id, byName: req.user.name || req.user.username || '' });
        }
        await chamado.save();
        if (mudouStatus) {
            const desc = fechou
                ? `Manutenção ${chamado.status.toLowerCase()}${chamado.cost ? ` — custo R$ ${chamado.cost.toFixed(2).replace('.', ',')}` : ''}${chamado.resolution ? `: ${chamado.resolution.slice(0, 160)}` : ''}`
                : `Manutenção: ${chamado.status}`;
            await hist.registrarEvento(req, chamado.patrimonyId, { type: 'manutencao', description: desc, refModel: 'PatrimonyMaintenance', refId: chamado._id, tagNumber: chamado.tagNumber });
            await sincronizarSituacaoDoBem(req, chamado.patrimonyId, chamado);
        }
        registrarAuditoria(req, { acao: 'alterar', entidade: 'manutenção', entidadeId: chamado._id, descricao: `Atualizou chamado de manutenção do bem ${chamado.tagNumber} (${chamado.status})` });
        res.json(toClient(await PatrimonyMaintenance.findById(chamado._id).populate(POPULATE).lean()));
    } catch (e) { next(e); }
};

/** DELETE /patrimony-maintenance/:id — só chamado aberto por engano (sem custo). */
exports.remove = async (req, res, next) => {
    try {
        const chamado = await PatrimonyMaintenance.findById(req.params.id);
        if (!chamado) throw erro(404, 'Chamado não encontrado.');
        if (chamado.cost > 0 || chamado.status === 'Concluído') throw erro(409, 'Chamado concluído ou com custo não pode ser excluído; use Cancelar.');
        await chamado.deleteOne();
        await sincronizarSituacaoDoBem(req, chamado.patrimonyId, chamado);
        registrarAuditoria(req, { acao: 'excluir', entidade: 'manutenção', entidadeId: chamado._id, descricao: `Excluiu chamado de manutenção do bem ${chamado.tagNumber}` });
        res.status(204).send();
    } catch (e) { next(e); }
};
