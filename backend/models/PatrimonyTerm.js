const mongoose = require('mongoose');

/**
 * Termo de responsabilidade: uma FOTOGRAFIA assinada dos bens que uma pessoa (ou uma sala) tinha
 * naquele dia. A lista não muda depois; se os bens mudarem, faz-se um termo novo.
 */
const itemSchema = new mongoose.Schema({
    patrimonyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patrimony', required: true },
    tagNumber: { type: String, default: '' },
    name: { type: String, default: '' },
    quantity: { type: Number, default: 1 },
    status: { type: String, default: '' },
}, { _id: false });

const patrimonyTermSchema = new mongoose.Schema({
    number: { type: String, required: true, unique: true },                     // TR-2026-0001
    type: { type: String, enum: ['responsavel', 'sala'], required: true },
    responsibleId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyResponsible' },
    sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonySector' },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation' },
    holderName: { type: String, required: true },                               // nome da pessoa ou "Setor / Sala"
    items: [itemSchema],
    declaration: { type: String, required: true },
    signerName: { type: String, default: '' },
    signature: { type: String, default: '' },                                   // imagem (data URL)
    signedAt: { type: Date },
    signedIp: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' },
    closedAt: { type: Date },
    closedReason: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('PatrimonyTerm', patrimonyTermSchema);
