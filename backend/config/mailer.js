const nodemailer = require('nodemailer');

// Sem SMTP configurado, o serviço fica em modo "no-op": loga um aviso uma
// única vez e nunca tenta enviar. Isso permite rodar o resto do sistema
// normalmente em ambientes onde e-mail ainda não foi configurado (dev,
// primeira instalação) sem quebrar nada.
let transporter = null;
let warnedMissingConfig = false;

const isConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const getTransporter = () => {
    if (!isConfigured()) return null;
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: Number(process.env.SMTP_PORT) === 465,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
    }
    return transporter;
};

// Nunca lança: e-mail é um "melhor esforço" e uma falha de envio (SMTP fora
// do ar, credencial errada, etc.) não pode derrubar o fluxo que a chamou
// (ex: criação de pedido). Retorna true/false só para log/observabilidade.
const sendMail = async ({ to, bcc, subject, html }) => {
    const transport = getTransporter();
    if (!transport) {
        if (!warnedMissingConfig) {
            console.warn('E-mail não configurado (SMTP_HOST/SMTP_USER/SMTP_PASS ausentes). Notificações por e-mail serão ignoradas.');
            warnedMissingConfig = true;
        }
        return false;
    }
    if (!to || (Array.isArray(to) && to.length === 0)) {
        return false;
    }

    try {
        await transport.sendMail({
            from: process.env.EMAIL_FROM || process.env.SMTP_USER,
            to,
            bcc,
            subject,
            html,
        });
        return true;
    } catch (error) {
        console.error('Falha ao enviar e-mail:', error.message);
        return false;
    }
};

module.exports = { sendMail, isConfigured };
