const mongoose = require('mongoose');

/**
 * Inventário / contagem de estoque.
 *
 * Guarda o saldo do sistema no momento da abertura (foto), o que foi contado
 * fisicamente e o ajuste aplicado — é a trilha que explica por que o saldo mudou.
 */
const countItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    // Foto do sistema na abertura (não muda durante a contagem)
    expectedQuantity: { type: Number, default: 0 },
    expectedLoose: { type: Number, default: 0 },
    // Contagem física
    countedQuantity: { type: Number, default: null },   // embalagens fechadas
    countedLoose: { type: Number, default: 0 },         // unidades avulsas
    countedAt: { type: Date },
    countedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, default: '' },
    // Ajuste aplicado na conciliação
    appliedAt: { type: Date },
    appliedQuantity: { type: Number },
    appliedLoose: { type: Number },
}, { _id: false });

const stockCountSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Em contagem', 'Conciliado', 'Cancelado'], default: 'Em contagem', index: true },
    blind: { type: Boolean, default: true },            // contagem cega: não mostra o saldo do sistema
    scopeCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    items: [countItemSchema],
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    closedAt: { type: Date },
    notes: { type: String, default: '' },
    lastChangeAt: { type: Date, default: Date.now },   // usado para a atualização em tempo real entre contadores
}, { timestamps: { createdAt: true, updatedAt: false } });

stockCountSchema.index({ createdAt: -1 });

module.exports = mongoose.model('StockCount', stockCountSchema);
