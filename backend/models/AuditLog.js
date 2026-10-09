const mongoose = require('mongoose');

/**
 * Trilha de auditoria: quem fez o quê, quando e de onde.
 * Responde perguntas como "quem mudou o preço deste produto?" ou
 * "quem excluiu esta nota fiscal?", que antes ficavam sem resposta.
 */
const auditLogSchema = new mongoose.Schema({
    acao: { type: String, required: true, index: true },        // criar, alterar, excluir, login, ...
    entidade: { type: String, required: true, index: true },    // produto, nota, pedido, usuario, ...
    entidadeId: { type: String, index: true },
    descricao: { type: String, default: '' },
    alteracoes: { type: Object, default: undefined },            // { campo: { de, para } }
    usuarioId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    usuarioNome: { type: String, default: '' },
    ip: { type: String, default: '' },
    quando: { type: Date, default: Date.now },   // índices declarados abaixo (um só por campo/ordem)
});

auditLogSchema.index({ quando: -1 });
// Mantém 2 anos de histórico e remove o mais antigo automaticamente
auditLogSchema.index({ quando: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 730, name: 'expira_2_anos' });

module.exports = mongoose.model('AuditLog', auditLogSchema);
