const mongoose = require('mongoose');

/**
 * Configurações gerais do sistema (documento único, _id "app").
 * Ficam no banco — e não no navegador — para que todos os computadores vejam o mesmo valor.
 */
const settingSchema = new mongoose.Schema({
    _id: { type: String, default: 'app' },
    // Limite padrão de "estoque baixo" para produtos sem estoque mínimo próprio
    lowStockDefault: { type: Number, min: 0, default: 20 },
}, { versionKey: false });

module.exports = mongoose.model('Setting', settingSchema);
