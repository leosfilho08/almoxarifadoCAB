const mongoose = require('mongoose');

/**
 * Lista para conferir com o estoque (ex.: contagem manuscrita do almoxarifado transcrita).
 * Cada linha guarda o que estava escrito e a decisão de quem conferiu: é um produto do sistema,
 * um item novo ou algo a ignorar. Não mexe no estoque — só organiza a conferência.
 */
const itemSchema = new mongoose.Schema({
    ref: { type: Number, required: true },
    page: { type: Number },
    name: { type: String, required: true },
    brand: { type: String, default: '' },
    spec: { type: String, default: '' },
    quantity: { type: Number, default: null },
    unit: { type: String, default: '' },
    pack: { type: String, default: '' },
    mark: { type: String, default: '' },           // marcas do papel (destaque, anotação "SG"…)
    note: { type: String, default: '' },
    check: { type: String, default: '' },          // dúvida de leitura da letra
    decision: { type: String, enum: ['Pendente', 'Vinculado', 'Novo', 'Ignorado'], default: 'Pendente' },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    confirmedQuantity: { type: Number, default: null },
    userNote: { type: String, default: '' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
}, { _id: false });

const conferenceListSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    source: { type: String, default: '', index: true },       // identifica a origem: evita importar duas vezes
    items: [itemSchema],
    struck: [{ page: Number, text: String, tick: String, how: String, _id: false }],   // riscados no papel (só consulta)
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: { createdAt: true, updatedAt: true } });

module.exports = mongoose.model('ConferenceList', conferenceListSchema);
