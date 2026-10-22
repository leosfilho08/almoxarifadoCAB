/** Leitura e gravação das configurações ajustáveis pela tela, com valores padrão. */
const AppSetting = require('../models/AppSetting');

const PADROES = {
    reservaExpiraDias: 0,          // 0 = desligado; N = reserva não retirada há N dias é liberada sozinha
    avisarAprovacaoPorEmail: true, // quando houver SMTP e o solicitante tiver e-mail
};

const lerConfiguracoes = async () => {
    const salvas = await AppSetting.find({ key: { $in: Object.keys(PADROES) } }).lean();
    const valores = { ...PADROES };
    for (const s of salvas) valores[s.key] = s.value;
    return valores;
};

const gravarConfiguracoes = async (novas) => {
    const aceitas = {};
    if ('reservaExpiraDias' in novas) {
        const n = Math.floor(Number(novas.reservaExpiraDias));
        if (isNaN(n) || n < 0 || n > 365) throw Object.assign(new Error('Dias para expirar a reserva: use um número de 0 a 365 (0 desliga).'), { statusCode: 400 });
        aceitas.reservaExpiraDias = n;
    }
    if ('avisarAprovacaoPorEmail' in novas) aceitas.avisarAprovacaoPorEmail = !!novas.avisarAprovacaoPorEmail;
    for (const [key, value] of Object.entries(aceitas)) await AppSetting.updateOne({ key }, { $set: { value } }, { upsert: true });
    return lerConfiguracoes();
};

module.exports = { lerConfiguracoes, gravarConfiguracoes, PADROES };
