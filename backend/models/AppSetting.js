const mongoose = require('mongoose');

/**
 * Configurações que o administrador ajusta pela tela (sem editar arquivos).
 * Uma linha por chave: { key: 'reservaExpiraDias', value: 15 }.
 */
const appSettingSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('AppSetting', appSettingSchema);
