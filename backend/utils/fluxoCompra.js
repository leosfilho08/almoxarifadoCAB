/**
 * Fluxo da solicitação de compra (regras puras, sem banco):
 *
 *   Pendente ──autoriza──▶ Aprovada ──compra──▶ Comprada ──chegou──▶ Chegou ──retirada──▶ Retirada
 *      │                      │  └─ compra física já em mãos ─────────▶ Chegou
 *      ├─ Recusada ("não autorizada", com motivo)
 *      └─ Cancelada (quem pediu desiste, ou o aprovador encerra)
 *
 * "Aprovada" e "Recusada" são os nomes gravados no banco; na tela aparecem como "Autorizada" e "Não autorizada".
 * Quem autoriza: ORDER_APPROVE (aprovador/admin). Quem compra, avisa a chegada e entrega: ENTRY_WRITE (almoxarife/admin).
 */
const { PERMISSIONS, can } = require('../config/permissions');

const STATUS = ['Pendente', 'Aprovada', 'Comprada', 'Chegou', 'Retirada', 'Recusada', 'Cancelada'];
const CATEGORIAS = ['Uso/Consumo', 'Suprimentos', 'Bens'];
const MODALIDADES = ['online', 'fisica'];

const TRANSICOES = {
    Pendente: ['Aprovada', 'Recusada', 'Cancelada'],
    Aprovada: ['Comprada', 'Chegou', 'Recusada', 'Cancelada', 'Pendente'],
    Comprada: ['Chegou'],
    Chegou: ['Retirada'],
    Retirada: [],
    Recusada: ['Pendente'],
    Cancelada: [],
};
const podeIr = (de, para) => (TRANSICOES[de] || []).includes(para);
const ABERTAS = ['Pendente', 'Aprovada', 'Comprada', 'Chegou'];

/** Mensagem de erro se o usuário NÃO pode fazer essa mudança; null se pode. */
const negarMudanca = (user, doc, para, { dono } = {}) => {
    const aprova = can(user, PERMISSIONS.ORDER_APPROVE);
    const compra = can(user, PERMISSIONS.ENTRY_WRITE);
    if (['Aprovada', 'Recusada'].includes(para) || (para === 'Pendente')) {
        return aprova ? null : 'Só quem autoriza compras (aprovador ou administrador) pode autorizar ou não autorizar.';
    }
    if (para === 'Cancelada') {
        if (dono && doc.status === 'Pendente') return null;
        return aprova ? null : 'Você só pode cancelar a própria solicitação enquanto ela aguarda autorização.';
    }
    if (para === 'Comprada' || para === 'Chegou') return compra ? null : 'Só o almoxarifado registra a compra e a chegada do material.';
    if (para === 'Retirada') return compra || dono ? null : 'Só o almoxarifado ou quem pediu registra a retirada.';
    return 'Mudança não permitida.';
};

/** Próximo código SC-AAAA-NNNN a partir do maior já usado no ano (não repete mesmo se houver exclusões). */
const proximoNumeroDe = (ultimo, ano) => {
    const m = new RegExp(`^SC-${ano}-(\\d+)$`).exec(String(ultimo || ''));
    return `SC-${ano}-${String((m ? Number(m[1]) : 0) + 1).padStart(4, '0')}`;
};

const inicioDoDia = (d) => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); return x.getTime(); };
/** Situação do prazo de uma compra online: { dias, atrasada } (dias > 0 = faltam; < 0 = passou). null se não se aplica. */
const situacaoPrazo = (doc, now = new Date()) => {
    if (!doc || doc.status !== 'Comprada' || !doc.expectedArrival) return null;
    const dias = Math.round((inicioDoDia(doc.expectedArrival) - inicioDoDia(now)) / 86400000);
    return { dias, atrasada: dias < 0 };
};

const dataBR = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const nomeDe = (v) => (v && typeof v === 'object' ? v.name || v.username || '' : '');

/**
 * Avisos (sino + balão) sobre solicitações de compra, de acordo com o papel de quem está logado.
 * `docs`: solicitações recentes já lidas do banco (requestedBy/sectorId populados).
 * O id muda a cada mudança de situação, então cada novidade volta como "não lida" e dispara o balão (alerta: true).
 */
const notificacoesCompra = (user, docs, now = new Date()) => {
    const out = [];
    const uid = String(user?.id || user?._id || '');
    const aprova = can(user, PERMISSIONS.ORDER_APPROVE);
    const compra = can(user, PERMISSIONS.ENTRY_WRITE);
    for (const d of docs) {
        const id = String(d._id || d.id);
        const meu = String(d.requestedBy?._id || d.requestedBy?.id || d.requestedBy || '') === uid;
        const quem = [nomeDe(d.requestedBy), nomeDe(d.sectorId)].filter(Boolean).join(' · ');
        const item = `${d.name} (${d.quantity} ${d.unit || 'un'})`;
        const base = { link: 'purchase-requests' };
        if (d.status === 'Pendente' && aprova && !meu) {
            out.push({ ...base, id: `sc:${id}:Pendente`, tipo: 'aviso', alerta: true, titulo: `Nova solicitação de compra ${d.number}`, mensagem: `${item}${quem ? ` — ${quem}` : ''}. Aguarda autorização.`, quando: d.createdAt });
        }
        if (d.status === 'Aprovada' && compra) {
            out.push({ ...base, id: `sc:${id}:Aprovada:c`, tipo: 'aviso', alerta: true, titulo: `Compra autorizada ${d.number}`, mensagem: `${item}${quem ? ` — ${quem}` : ''}. Pode comprar.`, quando: d.decidedAt || d.updatedAt });
        }
        const prazo = situacaoPrazo(d, now);
        if (prazo?.atrasada && (compra || meu)) {
            out.push({ ...base, id: `sc-atraso:${id}:${dataBR(d.expectedArrival)}`, tipo: 'erro', titulo: `Compra atrasada ${d.number}`, mensagem: `${d.name} deveria ter chegado em ${dataBR(d.expectedArrival)}.`, quando: d.expectedArrival });
        }
        if (meu) {
            const tit = {
                Aprovada: ['sucesso', false, 'Solicitação autorizada', 'foi autorizada. O almoxarifado vai comprar.'],
                Recusada: ['aviso', true, 'Solicitação não autorizada', `não foi autorizada.${d.decisionNote ? ` Motivo: ${d.decisionNote}` : ''}`],
                Comprada: ['sucesso', false, 'Compra realizada', `foi comprada${d.expectedArrival ? `; previsão de chegada: ${dataBR(d.expectedArrival)}` : ''}.`],
                Chegou: ['sucesso', true, 'Seu material chegou', 'chegou. Retire no almoxarifado.'],
            }[d.status];
            if (tit) out.push({ ...base, id: `sc:${id}:${d.status}`, tipo: tit[0], alerta: tit[1], titulo: `${tit[2]} ${d.number}`, mensagem: `${d.name} ${tit[3]}`, quando: d.updatedAt || d.createdAt });
        }
    }
    return out;
};

module.exports = { STATUS, CATEGORIAS, MODALIDADES, TRANSICOES, ABERTAS, podeIr, negarMudanca, proximoNumeroDe, situacaoPrazo, notificacoesCompra };
