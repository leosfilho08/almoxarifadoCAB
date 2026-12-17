const mongoose = require('mongoose');

/**
 * Conferência física de uma sala: o sistema lista o que DEVERIA estar lá e a pessoa confere,
 * lendo o QR de cada bem. Ao final: encontrados, faltantes, fora do lugar e desconhecidos.
 */
const itemSchema = new mongoose.Schema({
    patrimonyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patrimony', required: true },
    tagNumber: { type: String, default: '' },
    name: { type: String, default: '' },
    classification: { type: String, default: '' },
    status: { type: String, default: '' },                 // situação do bem (Ativo, Manutenção...)
    expected: { type: Boolean, default: true },            // o cadastro dizia que estava nesta sala
    found: { type: Boolean, default: false },
    foundAt: { type: Date },
    foundByName: { type: String, default: '' },
    fromLocationName: { type: String, default: '' },       // onde o cadastro dizia que estava (bem achado fora do lugar)
    fromSectorName: { type: String, default: '' },
    resolution: { type: String, default: '' },             // preenchido ao concluir: movido | mantido | nao_localizado | ok
}, { _id: false });

const unknownSchema = new mongoose.Schema({ tag: String, at: { type: Date, default: Date.now }, byName: { type: String, default: '' } }, { _id: false });

const inventorySchema = new mongoose.Schema({
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation', required: true, index: true },
    locationName: { type: String, default: '' },
    status: { type: String, enum: ['Aberta', 'Concluída', 'Cancelada'], default: 'Aberta', index: true },
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    startedByName: { type: String, default: '' },
    closedAt: { type: Date },
    items: { type: [itemSchema], default: [] },
    unknown: { type: [unknownSchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.model('PatrimonyInventory', inventorySchema);
