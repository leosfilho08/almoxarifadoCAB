const { NotificationSettings, SINGLETON_ID } = require('../models/NotificationSettings');
const { sendMail, isConfigured } = require('../config/mailer');
const User = require('../models/User');

const getSettings = async (req, res, next) => {
    try {
        // Cria o documento padrão na primeira leitura, para a tela sempre ter
        // algo para exibir/editar mesmo antes de qualquer configuração manual.
        const settings = await NotificationSettings.findByIdAndUpdate(
            SINGLETON_ID,
            {},
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        // A tela precisa saber se o SMTP está configurado para poder avisar o
        // admin, em vez de deixar ele "testar e não acontecer nada" sem saber por quê.
        res.json({ ...settings.toJSON(), emailConfigured: isConfigured() });
    } catch (error) {
        next(error);
    }
};

const updateSettings = async (req, res, next) => {
    try {
        const { orderCreatedSubject, orderCreatedBody } = req.body;
        const settings = await NotificationSettings.findByIdAndUpdate(
            SINGLETON_ID,
            { orderCreatedSubject, orderCreatedBody },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        res.json({ ...settings.toJSON(), emailConfigured: isConfigured() });
    } catch (error) {
        next(error);
    }
};

// Envia um e-mail de teste real usando a config SMTP atual, para o admin
// conseguir diagnosticar sozinho por que as notificações não estão chegando
// (SMTP não configurado, credencial errada, provedor bloqueando, etc.) sem
// precisar de acesso ao log do servidor.
const sendTestEmail = async (req, res, next) => {
    try {
        if (!isConfigured()) {
            return res.status(400).json({ message: 'SMTP não configurado no servidor (SMTP_HOST/SMTP_USER/SMTP_PASS ausentes em backend/.env). Configure e reinicie o backend antes de testar.' });
        }

        let { to } = req.body;
        if (!to) {
            const currentUser = await User.findById(req.user.id);
            to = currentUser?.email;
        }
        if (!to) {
            return res.status(400).json({ message: 'Informe um e-mail de destino, ou cadastre um e-mail no seu usuário (tela de Usuários).' });
        }

        const sent = await sendMail({
            to,
            subject: 'Teste de notificação — GAP Almoxarifado e Patrimônio',
            html: '<p>Se você recebeu este e-mail, a configuração de SMTP do sistema está funcionando corretamente.</p>',
        });

        if (!sent) {
            return res.status(502).json({ message: 'Falha ao enviar o e-mail de teste. Verifique host/porta/usuário/senha do SMTP e os logs do servidor para o erro detalhado.' });
        }

        res.json({ message: `E-mail de teste enviado para ${to}.` });
    } catch (error) {
        next(error);
    }
};

module.exports = { getSettings, updateSettings, sendTestEmail };
