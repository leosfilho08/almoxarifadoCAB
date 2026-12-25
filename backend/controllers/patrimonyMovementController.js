const mongoose = require('mongoose');
const PatrimonyMovement = require('../models/PatrimonyMovement');
const Patrimony = require('../models/Patrimony');
const PatrimonySector = require('../models/PatrimonySector');
const PatrimonyLocation = require('../models/PatrimonyLocation');
const User = require('../models/User');
const createGenericController = require('./genericController');
const toClient = require('../utils/toClient');
const { registrarAuditoria } = require('../utils/audit');
const { can, PERMISSIONS } = require('../config/permissions');
const hist = require('../utils/patrimonyHistory');

const POPULATE = ['patrimonyId', 'originSector', 'destinationSector', 'originLocation', 'destinationLocation', 'requestedBy', 'authorizedBy'];
const baseController = createGenericController(PatrimonyMovement, POPULATE);

const erro = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const idDe = (v) => String(v?._id || v?.id || v || '');
const ehId = (v) => mongoose.Types.ObjectId.isValid(String(v || '')) && String(v).length === 24;

/** Setores de patrimônio do usuário, lidos do banco (o token não os traz, e o admin pode mudar a qualquer hora). */
const setoresDoUsuario = async (reqUser) => {
    const u = await User.findById(reqUser.id).select('patrimonySectors').lean();
    return (u?.patrimonySectors || []).map(String);
};

/** Quem tem permissão de gestão enxerga tudo; os demais só os setores que lhes foram atribuídos. */
const podeMovimentar = async (reqUser, bem) => {
    if (can(reqUser, PERMISSIONS.PATRIMONY_WRITE)) return true;
    return (await setoresDoUsuario(reqUser)).includes(idDe(bem.sector));
};

/** Aplica a movimentação no bem (setor e, se informado, local) e registra no histórico do bem. */
const aplicarNoBem = async (mov, quem) => {
    const antes = await hist.fotografar(mov.patrimonyId);
    const set = { sector: idDe(mov.destinationSector) };
    if (mov.destinationLocation) set.location = idDe(mov.destinationLocation);
    await Patrimony.updateOne({ _id: mov.patrimonyId }, { $set: set });
    const depois = await hist.fotografar(mov.patrimonyId);
    for (const ev of hist.eventosDeMudanca(antes, depois).filter((e) => e.type === 'localizacao')) {
        const motivo = mov.reason ? ` — motivo: ${mov.reason}` : '';
        await hist.registrarEvento(quem, mov.patrimonyId, { type: 'movimentacao', description: `${ev.description.replace('Mudou de lugar — ', 'Movimentado — ')}${motivo}`, changes: ev.changes, refModel: 'PatrimonyMovement', refId: mov._id, tagNumber: depois?.tagNumber });
    }
};

const patrimonyMovementController = {
    ...baseController,

    /**
     * POST /patrimony-movements — pedido de movimentação.
     * Os dados de quem pediu e a origem NUNCA vêm do cliente: saem do token e do cadastro do bem.
     * Quem gerencia o patrimônio tem o pedido autorizado na hora; os demais ficam Pendentes.
     */
    request: async (req, res, next) => {
        try {
            const { patrimonyId, destinationSector, destinationLocation, reason } = req.body || {};
            if (!ehId(patrimonyId)) throw erro(400, 'Escolha o bem a movimentar.');
            if (!ehId(destinationSector)) throw erro(400, 'Escolha o setor de destino.');
            const bem = await Patrimony.findOne({ _id: patrimonyId, isActive: { $ne: false } }).lean();
            if (!bem) throw erro(404, 'Bem não encontrado.');
            if (bem.status === 'Baixado') throw erro(409, 'Este bem foi baixado e não pode ser movimentado.');
            if (!(await podeMovimentar(req.user, bem))) throw erro(403, 'Este bem não pertence a um setor sob sua responsabilidade.');

            const [setor, local] = await Promise.all([
                PatrimonySector.findOne({ _id: destinationSector, isActive: { $ne: false } }).lean(),
                destinationLocation ? PatrimonyLocation.findById(destinationLocation).lean() : null,
            ]);
            if (!setor) throw erro(400, 'Setor de destino inválido.');
            if (destinationLocation && !local) throw erro(400, 'Local de destino inválido.');

            const mesmoSetor = idDe(bem.sector) === String(destinationSector);
            const mesmoLocal = !destinationLocation || idDe(bem.location) === String(destinationLocation);
            if (mesmoSetor && mesmoLocal) throw erro(400, 'O bem já está nesse setor e local.');

            if (await PatrimonyMovement.exists({ patrimonyId: bem._id, status: 'Pendente' })) {
                throw erro(409, 'Já existe um pedido de movimentação pendente para este bem.');
            }

            // Gestão move na hora. Solicitante também, se o administrador deixou ligado (padrão) — e só bens
            // dos setores dele (checado acima); tudo fica no histórico do bem e na auditoria com o nome de quem moveu.
            const direto = can(req.user, PERMISSIONS.PATRIMONY_WRITE)
                || (await require('../utils/settings').lerConfiguracoes()).solicitanteMovimentaDireto;
            const mov = await PatrimonyMovement.create({
                patrimonyId: bem._id,
                originSector: bem.sector, originLocation: bem.location || undefined,
                destinationSector, destinationLocation: destinationLocation || undefined,
                quantity: bem.quantity || 1,
                reason: String(reason || '').trim().slice(0, 500),
                requestedBy: req.user.id,
                status: direto ? 'Autorizado' : 'Pendente',
                ...(direto ? { authorizedBy: req.user.id, authorizedAt: new Date() } : {}),
            });
            if (direto) await aplicarNoBem(mov, req);

            registrarAuditoria(req, {
                acao: 'criar', entidade: 'movimentação', entidadeId: mov._id,
                descricao: `${direto ? 'Moveu' : 'Pediu para mover'} "${bem.tagNumber} ${bem.name}" para ${setor.name}${local ? ` / ${local.name}` : ''}`,
            });
            const completo = await PatrimonyMovement.findById(mov._id).populate(POPULATE).lean();
            res.status(201).json(toClient(completo));
        } catch (e) { next(e); }
    },

    /** GET /patrimony-movements/mine — pedidos que fiz ou que envolvem os meus setores. */
    mine: async (req, res, next) => {
        try {
            const meus = await setoresDoUsuario(req.user);
            const docs = await PatrimonyMovement.find({
                $or: [{ requestedBy: req.user.id }, { originSector: { $in: meus } }, { destinationSector: { $in: meus } }],
            }).sort({ createdAt: -1 }).limit(200).populate(POPULATE).lean();
            res.json(toClient(docs));
        } catch (e) { next(e); }
    },

    /**
     * PUT /patrimony-movements/:id — gestão: autorizar, negar ou cancelar.
     * Só se decide um pedido Pendente (nunca reaplica nem desfaz um já decidido).
     */
    update: async (req, res, next) => {
        try {
            const { status } = req.body || {};
            if (!['Autorizado', 'Negado', 'Cancelado'].includes(status)) throw erro(400, 'Situação inválida.');
            const mov = await PatrimonyMovement.findById(req.params.id);
            if (!mov) throw erro(404, 'Movimentação não encontrada.');
            if (mov.status !== 'Pendente') throw erro(409, `Este pedido já foi decidido (${mov.status}).`);

            if (status === 'Autorizado') {
                const bem = await Patrimony.findById(mov.patrimonyId).lean();
                if (!bem) throw erro(404, 'Patrimônio não encontrado.');
                if (idDe(bem.sector) !== idDe(mov.originSector)) throw erro(409, 'O bem já mudou de setor desde o pedido. Negue este pedido e peça novamente.');
            }
            // "reivindica" o pedido de forma atômica: duas autorizações simultâneas não aplicam duas vezes
            const reivindicado = await PatrimonyMovement.findOneAndUpdate(
                { _id: mov._id, status: 'Pendente' },
                { $set: { status, authorizedBy: req.user.id, authorizedAt: new Date() } },
                { returnDocument: 'after' },
            );
            if (!reivindicado) throw erro(409, 'Este pedido acabou de ser decidido por outra pessoa.');
            if (status === 'Autorizado') {
                try { await aplicarNoBem(reivindicado, req); }
                catch (e) { await PatrimonyMovement.updateOne({ _id: mov._id }, { $set: { status: 'Pendente' }, $unset: { authorizedBy: 1, authorizedAt: 1 } }); throw e; }
            }
            registrarAuditoria(req, { acao: 'atualizar', entidade: 'movimentação', entidadeId: mov._id, descricao: `${status} a movimentação de patrimônio ${mov._id}` });
            const completo = await PatrimonyMovement.findById(mov._id).populate(POPULATE).lean();
            res.json(toClient(completo));
        } catch (e) { next(e); }
    },

    /** POST /patrimony-movements/:id/cancel — quem pediu cancela o próprio pedido enquanto está Pendente. */
    cancelOwn: async (req, res, next) => {
        try {
            const mov = await PatrimonyMovement.findOneAndUpdate(
                { _id: req.params.id, requestedBy: req.user.id, status: 'Pendente' },
                { $set: { status: 'Cancelado' } }, { returnDocument: 'after' },
            );
            if (!mov) throw erro(404, 'Pedido não encontrado ou já decidido.');
            registrarAuditoria(req, { acao: 'atualizar', entidade: 'movimentação', entidadeId: mov._id, descricao: 'Cancelou o próprio pedido de movimentação' });
            res.json(toClient(await PatrimonyMovement.findById(mov._id).populate(POPULATE).lean()));
        } catch (e) { next(e); }
    },
};

module.exports = patrimonyMovementController;
module.exports.setoresDoUsuario = setoresDoUsuario;
