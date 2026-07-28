const User = require('../models/User');
const { NotificationSettings, SINGLETON_ID } = require('../models/NotificationSettings');
const { sendMail } = require('../config/mailer');

// Substitui {{placeholder}} pelos valores do pedido. Placeholders sem valor
// correspondente são deixados como estão (não quebra o template).
const renderTemplate = (template, values) => {
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key) => (
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
    ));
};

// Dispara e-mail para os admins avisando de um novo pedido. Roda em segundo
// plano (fire-and-forget, chamado sem await bloqueante) e nunca deve lançar
// erro para quem chamou: falha aqui não pode impedir a criação do pedido.
const notifyOrderCreated = async (populatedOrder) => {
    try {
        const [settings, admins] = await Promise.all([
            NotificationSettings.findById(SINGLETON_ID),
            User.find({ role: 'Admin', email: { $exists: true, $ne: '' } }).select('email'),
        ]);

        const adminEmails = admins.map(a => a.email).filter(Boolean);
        if (adminEmails.length === 0) return;

        const subjectTemplate = settings?.orderCreatedSubject || 'Novo pedido registrado — {{sectorName}}';
        const bodyTemplate = settings?.orderCreatedBody || 'Um novo pedido foi registrado por {{createdByName}} para o setor {{sectorName}}.';

        const itemsList = (populatedOrder.items || [])
            .map(item => `- ${item.productId?.name || 'Produto'} (Qtd: ${item.quantity})`)
            .join('\n');

        const values = {
            sectorName: populatedOrder.sectorId?.name || 'N/A',
            createdByName: populatedOrder.createdBy?.name || 'N/A',
            itemsList: itemsList || 'Nenhum item.',
            orderId: populatedOrder.id || populatedOrder._id,
        };

        const subject = renderTemplate(subjectTemplate, values);
        const bodyText = renderTemplate(bodyTemplate, values);
        const html = bodyText.split('\n').map(line => `<p>${line}</p>`).join('');

        await sendMail({
            to: process.env.EMAIL_FROM || adminEmails[0],
            bcc: adminEmails,
            subject,
            html,
        });
    } catch (error) {
        console.error('Falha ao preparar notificação de novo pedido:', error.message);
    }
};

module.exports = { notifyOrderCreated, renderTemplate };
