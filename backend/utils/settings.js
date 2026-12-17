/** Leitura e gravação das configurações ajustáveis pela tela, com valores padrão. */
const AppSetting = require('../models/AppSetting');

const PADROES = {
    reservaExpiraDias: 0,          // 0 = desligado; N = reserva não retirada há N dias é liberada sozinha
    avisarAprovacaoPorEmail: true, // quando houver SMTP e o solicitante tiver e-mail
    retiradaDias: [1, 4],          // dias da semana em que se retira material (0 = domingo ... 6 = sábado); padrão: segunda e quinta
    solicitanteMovimentaDireto: true, // solicitante move os bens do próprio setor na hora (sem esperar autorização)
    origemCompras: 'Rua Dom Bosco, 1308, Boa Vista, Recife - PE, 50070-070',   // de onde o comprador sai (e volta) no roteiro de compras
    estoqueBaixoGeral: 20,         // "Pouco" na consulta pública: produto sem ponto de reposição próprio
};

/** Valida a lista de dias de retirada: números de 0 a 6, sem repetir, ao menos um. */
const diasDeRetirada = (v) => {
    const lista = [...new Set((Array.isArray(v) ? v : []).map(Number))];
    if (!lista.length || lista.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
        throw Object.assign(new Error('Escolha ao menos um dia da semana para a retirada.'), { statusCode: 400 });
    }
    return lista.sort((a, b) => a - b);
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
    if ('retiradaDias' in novas) aceitas.retiradaDias = diasDeRetirada(novas.retiradaDias);
    if ('solicitanteMovimentaDireto' in novas) aceitas.solicitanteMovimentaDireto = !!novas.solicitanteMovimentaDireto;
    if ('estoqueBaixoGeral' in novas) {
        const n = Math.floor(Number(novas.estoqueBaixoGeral));
        if (isNaN(n) || n < 1 || n > 9999) throw Object.assign(new Error('Estoque baixo: use um número de 1 a 9999.'), { statusCode: 400 });
        aceitas.estoqueBaixoGeral = n;
    }
    if ('origemCompras' in novas) {
        const t = String(novas.origemCompras || '').trim();
        if (t.length < 5 || t.length > 300) throw Object.assign(new Error('Endereço de saída das compras: escreva o endereço completo (até 300 letras).'), { statusCode: 400 });
        aceitas.origemCompras = t;
    }
    if ('avisarAprovacaoPorEmail' in novas) aceitas.avisarAprovacaoPorEmail = !!novas.avisarAprovacaoPorEmail;
    for (const [key, value] of Object.entries(aceitas)) await AppSetting.updateOne({ key }, { $set: { value } }, { upsert: true });
    return lerConfiguracoes();
};

module.exports = { lerConfiguracoes, gravarConfiguracoes, PADROES, diasDeRetirada };
