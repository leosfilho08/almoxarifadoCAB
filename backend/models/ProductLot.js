const mongoose = require('mongoose');

/**
 * Validade de um lote recebido (material de limpeza, primeiros socorros, alimentos).
 * Quanto ainda resta de cada lote é CALCULADO a partir do estoque atual (ver utils/validade.js),
 * por isso pedidos, devoluções e contagens não precisam mexer aqui.
 */
const productLotSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    expiryDate: { type: Date, required: true },               // meio-dia UTC do dia do vencimento
    quantity: { type: Number, required: true, min: 0.001 },   // na unidade de estoque
    lotCode: { type: String, trim: true, default: '' },
    entryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductEntry' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' },
    closedAt: { type: Date },                                  // retirado do controle (descartado, acabou...)
    closedReason: { type: String, default: '' },
}, { timestamps: true });

productLotSchema.index({ closedAt: 1, expiryDate: 1 });

module.exports = mongoose.model('ProductLot', productLotSchema);
