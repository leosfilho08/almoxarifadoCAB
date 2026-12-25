/**
 * Notificações para o sino do cabeçalho.
 *
 * Não existe uma coleção própria: tudo é calculado na hora, a partir do que já existe
 * (pedidos, backup, reservas). Cada notificação tem um ID estável; o navegador decide
 * sozinho o que já foi lido (não há "marcar como lido" no servidor).
 */
const Order = require('../models/Order');
const { PERMISSIONS, can } = require('../config/permissions');

const DIAS_JANELA_PEDIDOS = 14;      // pedidos do próprio usuário: mudanças de status recentes
const DIAS_RESERVA_PARADA = 7;       // a partir de quantos dias uma reserva vira alerta
const HORAS_PENDENTE_APROVADOR = 24; // a partir de quando um pendente aparece pro aprovador

const { avisosEmprestimo, avisosGarantia, avisosValidade } = require('./avisosControle');
const { DIAS_AVISO } = require('./validade');

const listarNotificacoes = async (user) => {
    const agora = Date.now();
    const notificacoes = [];

    // 1) Pedidos do próprio usuário com decisão recente (autorizado ou negado)
    const desde = new Date(agora - DIAS_JANELA_PEDIDOS * 86400000);
    if (user?.id) {
        const meus = await Order.find({
            createdBy: user.id,
            status: { $in: ['Autorizado', 'Negado'] },
            $or: [{ authorizedAt: { $gte: desde } }, { deniedAt: { $gte: desde } }],
        }).select('number status authorizedAt deniedAt denialReason sectorId').populate('sectorId', 'name').sort({ createdAt: -1 }).limit(20).lean();
        for (const o of meus) {
            const quando = o.status === 'Negado' ? o.deniedAt : o.authorizedAt;
            if (!quando) continue;   // pedido antigo, de antes deste campo existir
            notificacoes.push({
                id: `pedido:${o._id}:${o.status}`,
                tipo: o.status === 'Autorizado' ? 'sucesso' : 'aviso',
                titulo: o.status === 'Autorizado' ? 'Pedido autorizado' : o.denialReason?.startsWith('Reserva expirada') ? 'Reserva expirada' : 'Pedido negado',
                mensagem: `Pedido #${o.number || String(o._id).slice(-6).toUpperCase()}${o.sectorId?.name ? ` (${o.sectorId.name})` : ''} foi ${o.status.toLowerCase()}.${o.denialReason ? ` ${o.denialReason}` : ''}`,
                quando, link: 'orders',
            });
        }
        // Cancelado por OUTRA pessoa (quem cancelou o próprio pedido não precisa ser avisado)
        const cancelados = await Order.find({ createdBy: user.id, status: 'Cancelado', cancelledAt: { $gte: desde }, cancelledBy: { $ne: user.id } })
            .select('number cancelledAt cancelReason').sort({ cancelledAt: -1 }).limit(10).lean();
        for (const o of cancelados) {
            notificacoes.push({
                id: `pedido:${o._id}:Cancelado`, tipo: 'aviso', titulo: 'Pedido cancelado',
                mensagem: `Pedido #${o.number || String(o._id).slice(-6).toUpperCase()} foi cancelado. ${o.cancelReason || ''}`.trim(),
                quando: o.cancelledAt, link: 'orders',
            });
        }
    }

    // 2) Reservas paradas — para quem entrega ou administra
    if (can(user, PERMISSIONS.ORDER_DELIVER) || can(user, PERMISSIONS.USER_MANAGE)) {
        const limite = new Date(agora - DIAS_RESERVA_PARADA * 86400000);
        const paradas = await Order.find({ status: 'Autorizado', stockMode: 'reserva', stockReleasedAt: { $exists: false }, authorizedAt: { $lte: limite } })
            .select('number authorizedAt sectorId').populate('sectorId', 'name').sort({ authorizedAt: 1 }).limit(10).lean();
        for (const o of paradas) {
            const dias = Math.floor((agora - new Date(o.authorizedAt).getTime()) / 86400000);
            notificacoes.push({
                id: `reserva:${o._id}:${dias}`,
                tipo: dias >= 14 ? 'erro' : 'aviso',
                titulo: 'Reserva aguardando retirada',
                mensagem: `Pedido #${o.number || String(o._id).slice(-6).toUpperCase()}${o.sectorId?.name ? ` (${o.sectorId.name})` : ''} está reservado há ${dias} dia(s) sem ser retirado.`,
                quando: o.authorizedAt, link: 'orders',
            });
        }
    }

    // 2b) Pedidos novos aguardando decisão — para quem aprova, entrega ou administra.
    //     O ID muda a cada pedido novo: chegou outro, o aviso volta a aparecer como "não lido".
    if (can(user, PERMISSIONS.ORDER_APPROVE) || can(user, PERMISSIONS.ORDER_DELIVER) || can(user, PERMISSIONS.USER_MANAGE)) {
        const pendentes = await Order.find({ status: 'Pendente' }).select('createdAt sectorId requesterName').populate('sectorId', 'name').sort({ createdAt: -1 }).limit(50).lean();
        if (pendentes.length) {
            const novo = pendentes[0];
            const de = [novo.requesterName, novo.sectorId?.name].filter(Boolean).join(' · ');
            notificacoes.push({
                id: `pedido-pendente:${novo._id}:${pendentes.length}`,
                tipo: 'aviso', alerta: true,
                titulo: pendentes.length === 1 ? 'Novo pedido pendente' : `${pendentes.length} pedidos pendentes`,
                mensagem: `${pendentes.length === 1 ? 'Chegou um pedido' : 'O mais recente'}${de ? ` de ${de}` : ''} e aguarda decisão.`,
                quando: novo.createdAt, link: 'orders',
            });
        }
    }

    // 3) Pendentes há muito tempo — para quem aprova
    if (can(user, PERMISSIONS.ORDER_APPROVE)) {
        const limite = new Date(agora - HORAS_PENDENTE_APROVADOR * 3600000);
        const total = await Order.countDocuments({ status: 'Pendente', createdAt: { $lte: limite } });
        if (total > 0) {
            notificacoes.push({
                id: `pendentes:${new Date().toISOString().slice(0, 13)}`,   // muda a cada hora (evita repetir sempre o mesmo id)
                tipo: 'aviso', titulo: 'Pedidos aguardando aprovação',
                mensagem: `${total} pedido(s) pendente(s) há mais de ${HORAS_PENDENTE_APROVADOR}h.`,
                quando: new Date(), link: 'orders',
            });
        }
    }

    // 4) Backup atrasado — para quem administra o backup
    if (can(user, PERMISSIONS.BACKUP_MANAGE)) {
        try {
            const status = require('./autoBackup').situacao();
            if (status.atrasado) {
                notificacoes.push({
                    id: `backup:${new Date().toISOString().slice(0, 13)}`,
                    tipo: 'erro', titulo: 'Backup atrasado',
                    mensagem: 'Não há backup verificado nas últimas 30 horas.',
                    quando: new Date(), link: 'settings',
                });
            }
        } catch { /* backup automático desligado */ }
    }

    // 5) Solicitações de compra: nova para autorizar, autorizada para comprar, andamento das minhas, compras atrasadas
    try {
        const PurchaseRequest = require('../models/PurchaseRequest');
        const { notificacoesCompra } = require('./fluxoCompra');
        const recentes = new Date(agora - DIAS_JANELA_PEDIDOS * 86400000);
        const docs = await PurchaseRequest.find({ $or: [{ status: { $in: ['Pendente', 'Aprovada', 'Comprada'] } }, { updatedAt: { $gte: recentes } }] })
            .select('number name quantity unit status requestedBy sectorId createdAt updatedAt decidedAt decisionNote expectedArrival')
            .populate('requestedBy', 'name username').populate('sectorId', 'name').sort({ updatedAt: -1 }).limit(60).lean();
        notificacoes.push(...notificacoesCompra(user, docs));
    } catch { /* solicitações indisponíveis: o resto do sino continua */ }

    // 7) Serviços do colégio atrasados ou a vencer
    if (can(user, PERMISSIONS.PATRIMONY_WRITE)) {
        try {
            const ServiceReport = require('../models/ServiceReport');
            const { avisosServico } = require('./servicos');
            const finalizados = await ServiceReport.find({ status: 'Finalizado' }).select('type title serviceDate nextDate').sort({ serviceDate: -1 }).limit(300).lean();
            notificacoes.push(...avisosServico(finalizados, new Date(agora)));
        } catch { /* o resto do sino continua */ }
    }

    // 6) Empréstimos atrasados e garantias terminando — para quem cuida do patrimônio
    if (can(user, PERMISSIONS.PATRIMONY_WRITE)) {
        try {
            const EquipmentLoan = require('../models/EquipmentLoan');
            const atrasados = await EquipmentLoan.find({ open: true, dueAt: { $lt: new Date(agora) } }).select('number name tagNumber borrowerName dueAt').sort({ dueAt: 1 }).limit(10).lean();
            notificacoes.push(...avisosEmprestimo(atrasados, new Date(agora)));
        } catch { /* o resto do sino continua */ }
        try {
            const Patrimony = require('../models/Patrimony');
            const bens = await Patrimony.find({ status: { $ne: 'Baixado' }, warrantyUntil: { $gte: new Date(agora - 86400000), $lte: new Date(agora + DIAS_AVISO * 86400000) } })
                .select('name tagNumber warrantyUntil').sort({ warrantyUntil: 1 }).limit(50).lean();
            notificacoes.push(...avisosGarantia(bens, new Date(agora)));
        } catch { /* idem */ }
    }

    // 7) Validades vencidas ou vencendo — para quem cuida do estoque
    if (can(user, PERMISSIONS.ENTRY_WRITE) || can(user, PERMISSIONS.PRODUCT_WRITE)) {
        try {
            notificacoes.push(...avisosValidade(await require('./lotes').lotesAbertos(), new Date(agora)));
        } catch { /* idem */ }
    }

    return notificacoes.sort((a, b) => new Date(b.quando) - new Date(a.quando)).slice(0, 40);
};

module.exports = { listarNotificacoes };
