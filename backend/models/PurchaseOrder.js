const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 0.001 },          // na unidade de estoque (ex.: pacote, kg)
    price: { type: Number, required: true, min: 0, default: 0 },     // preço combinado por unidade de estoque
    receivedQuantity: { type: Number, default: 0, min: 0 },          // somado das notas conciliadas
}, { _id: false });

/**
 * Pedido de compra: o que foi pedido a UM fornecedor. Depois, a nota fiscal que chega
 * é conciliada com ele (pedido × nota), mostrando o que veio, o que faltou e o que mudou de preço.
 */
const purchaseOrderSchema = new mongoose.Schema({
    number: { type: String, required: true, unique: true },          // PC-2026-0001
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    status: { type: String, enum: ['Rascunho', 'Enviado', 'Parcial', 'Recebido', 'Cancelado'], default: 'Rascunho' },
    items: { type: [itemSchema], validate: (v) => v.length > 0 },
    notes: { type: String, default: '' },
    expectedDate: { type: Date },
    sentAt: { type: Date },
    receivedAt: { type: Date },
    entryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProductEntry' }],   // notas conciliadas
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

purchaseOrderSchema.index({ supplierId: 1, status: 1 });
purchaseOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
