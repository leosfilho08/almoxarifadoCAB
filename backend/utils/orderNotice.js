/**
 * Aviso a quem pediu quando o pedido é AUTORIZADO.
 *
 *  - E-mail automático: se o servidor de e-mail estiver configurado (o mesmo do relatório
 *    mensal), a opção estiver ligada em Configurações e quem pediu tiver e-mail.
 *  - WhatsApp: sem custo e sem integração paga — a tela de Pedidos oferece o botão
 *    "Avisar pelo WhatsApp", que abre a conversa com a mensagem pronta (o almoxarife só envia).
 */
const log = require('./logger');

const numeroWhatsapp = (bruto) => {
    const d = String(bruto || '').replace(/\D/g, '');
    if (d.length < 10) return '';
    return d.length <= 11 ? `55${d}` : d;            // número brasileiro sem DDI ganha o 55
};
const emailValido = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || ''));

/** Mensagem curta usada no e-mail e no WhatsApp. */
const textoAviso = (order) => {
    const num = order.number || String(order._id).slice(-6).toUpperCase();
    const itens = (order.items || []).slice(0, 8).map((i) => `• ${i.productId?.name || 'item'}: ${i.quantity}`).join('\n');
    return `Olá! Seu pedido de material #${num}${order.sectorId?.name ? ` (${order.sectorId.name})` : ''} foi AUTORIZADO e já está separado no almoxarifado.\n${itens}${(order.items || []).length > 8 ? '\n• ...' : ''}\n\nPasse no almoxarifado para retirar. — GAP · Colégio Americano Batista`;
};

/** Envia o e-mail de pedido autorizado (silencioso se não houver como enviar). */
const avisarAutorizacaoPorEmail = async (order) => {
    try {
        const { lerConfiguracoes } = require('./settings');
        const { configuracao } = require('./monthlyEmail');
        const cfg = configuracao();
        if (!cfg.host) return { enviado: false, motivo: 'sem servidor de e-mail' };
        if (!(await lerConfiguracoes()).avisarAprovacaoPorEmail) return { enviado: false, motivo: 'desligado' };
        const destino = order.createdBy?.email || (emailValido(order.requesterContact) ? order.requesterContact : '');
        if (!emailValido(destino)) return { enviado: false, motivo: 'sem e-mail de quem pediu' };
        const nodemailer = require('nodemailer');
        const t = nodemailer.createTransport({ host: cfg.host, port: cfg.porta, secure: cfg.porta === 465, auth: cfg.usuario ? { user: cfg.usuario, pass: process.env.SMTP_PASS || '' } : undefined });
        await t.sendMail({ from: cfg.remetente || 'GAP <nao-responda@localhost>', to: destino,
            subject: `Pedido de material #${order.number || String(order._id).slice(-6).toUpperCase()} autorizado`, text: textoAviso(order) });
        return { enviado: true, para: destino };
    } catch (e) {
        log.warn(`Aviso por e-mail do pedido ${order._id} não enviado: ${e.message}`);
        return { enviado: false, motivo: e.message };
    }
};

module.exports = { avisarAutorizacaoPorEmail, textoAviso, numeroWhatsapp, emailValido };
