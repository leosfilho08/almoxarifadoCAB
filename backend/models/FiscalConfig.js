const mongoose = require('mongoose');

/** Configuração e andamento da ligação com a Receita (uma só linha). O certificado em si fica em arquivo, não no banco. */
const fiscalConfigSchema = new mongoose.Schema({
    chave: { type: String, default: 'fiscal', unique: true },
    ativo: { type: Boolean, default: true },                       // busca automática ligada
    ambiente: { type: String, enum: ['producao', 'homologacao'], default: 'producao' },
    cUF: { type: Number, default: 26 },                            // UF da escola (26 = Pernambuco)
    cienciaAutomatica: { type: Boolean, default: true },           // registra a ciência da operação para liberar o XML
    ultNSU: { type: String, default: '000000000000000' },
    maxNSU: { type: String, default: '000000000000000' },
    proximaConsultaEm: { type: Date },
    ultimaConsultaEm: { type: Date },
    ultimoErro: { type: String, default: '' },
    tlsSemVerificar: { type: Boolean, default: false },            // só se a cadeia de certificados da Receita não for reconhecida
    certCnpj: { type: String, default: '' },
    certNome: { type: String, default: '' },
    certValidade: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('FiscalConfig', fiscalConfigSchema);
