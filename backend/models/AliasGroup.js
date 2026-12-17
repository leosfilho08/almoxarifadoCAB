const mongoose = require('mongoose');

/**
 * Dicionário de apelidos APRENDIDO: cada grupo reúne nomes que as pessoas usam para a mesma coisa
 * (ex.: "saco alvejado", "pano de chão"). Nasce sozinho quando alguém salva um produto com apelidos,
 * e passa a ser sugerido nas próximas entradas, manuais ou por XML, de itens parecidos.
 */
const aliasGroupSchema = new mongoose.Schema({
    terms: { type: [String], default: [] },   // apelidos (é o que se sugere)
    names: { type: [String], default: [] },   // nomes de produto que usaram esses apelidos (só servem para reconhecer itens parecidos)
}, { timestamps: true });

module.exports = mongoose.model('AliasGroup', aliasGroupSchema);
