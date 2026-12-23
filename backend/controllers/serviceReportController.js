const ServiceReport = require('../models/ServiceReport');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { criarNumerado } = require('../utils/numeracao');
const { TIPOS, limpar, faltaParaFinalizar } = require('../utils/servicos');

const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const wrap = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (e) { next(e); } };
const audit = (req, r, acao, verbo) => registrarAuditoria(req, { acao, entidade: 'relatório de serviço', entidadeId: r._id, descricao: `${verbo} ${r.number} (${TIPOS[r.type] || r.type})` });

const carregar = async (id) => {
    const r = await ServiceReport.findById(id);
    if (!r) throw erro(404, 'Relatório não encontrado.');
    return r;
};
const conferirFinalizacao = (dados) => {
    const falta = faltaParaFinalizar(dados);
    if (falta.length) throw erro(400, `Para finalizar, falta: ${falta.join('; ')}.`);
};
const marcaFinal = (req) => ({ status: 'Finalizado', finalizedAt: new Date(), finalizedBy: req.user.id });

module.exports = {
    // a lista vem sem fotos nem assinaturas (pesadas); o detalhe traz tudo
    list: wrap(async (req, res) => {
        const lista = await ServiceReport.find({}).select('-photos -technicianSignature -schoolSignature -checklist -items -plans').sort({ serviceDate: -1, createdAt: -1 }).lean();
        res.json(toClient(lista));
    }),

    get: wrap(async (req, res) => res.json(toClient((await carregar(req.params.id)).toObject()))),

    create: wrap(async (req, res) => {
        const d = limpar(req.body);
        const finalizar = req.body.finalize === true;
        if (finalizar) conferirFinalizacao(d);
        const r = await criarNumerado(ServiceReport, 'RS', { ...d, ...(finalizar ? marcaFinal(req) : {}), createdBy: req.user.id, createdByName: req.user.name || req.user.username || '' });
        audit(req, r, 'criar', finalizar ? 'Registrou e finalizou' : 'Registrou o rascunho');
        res.status(201).json(toClient(r.toObject ? r.toObject() : r));
    }),

    update: wrap(async (req, res) => {
        const r = await carregar(req.params.id);
        if (r.status !== 'Rascunho') throw erro(409, `Relatório ${r.status.toLowerCase()} não pode ser alterado.`);
        const d = limpar(req.body);
        const finalizar = req.body.finalize === true;
        if (finalizar) conferirFinalizacao(d);
        r.set({ ...d, ...(finalizar ? marcaFinal(req) : {}) });
        await r.save();
        audit(req, r, 'alterar', finalizar ? 'Finalizou' : 'Editou');
        res.json(toClient(r.toObject()));
    }),

    /** Rascunho pode ser apagado; finalizado só é cancelado, com motivo (fica no histórico). */
    cancel: wrap(async (req, res) => {
        const r = await carregar(req.params.id);
        const motivo = String(req.body.reason || '').trim();
        if (r.status === 'Rascunho') {
            await r.deleteOne();
            audit(req, r, 'excluir', 'Excluiu o rascunho');
            return res.json({ deleted: true });
        }
        if (r.status === 'Cancelado') throw erro(409, 'Este relatório já está cancelado.');
        if (motivo.length < 3) throw erro(400, 'Escreva o motivo do cancelamento.');
        r.set({ status: 'Cancelado', cancelledAt: new Date(), cancelReason: motivo.slice(0, 300) });
        await r.save();
        audit(req, r, 'alterar', 'Cancelou');
        res.json(toClient(r.toObject()));
    }),
};
