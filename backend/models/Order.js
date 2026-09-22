const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    // 'pack' = unidade inteira (ex.: pacote) | 'fraction' = unidade fracionada (ex.: folha)
    unitType: { type: String, enum: ['pack', 'fraction'], default: 'pack' },
}, { _id: false });

// Devolução: itens (ou parte deles) que voltaram ao almoxarifado depois da retirada
const returnItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitType: { type: String, enum: ['pack', 'fraction'], default: 'pack' },
}, { _id: false });

const returnSchema = new mongoose.Schema({
    items: [returnItemSchema],
    reason: { type: String, default: '' },
    returnedAt: { type: Date, default: Date.now },
    registeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

const orderSchema = new mongoose.Schema({
    sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector', required: true },
    items: [orderItemSchema],
    status: {
        type: String,
        enum: ['Pendente', 'Autorizado', 'Negado'],
        default: 'Pendente',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorizedAt: { type: Date },
    authorizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    comments: { type: String, default: '' },
    itemsUpdatedAt: { type: Date },
    returns: { type: [returnSchema], default: [] },
    isActive: { type: Boolean, default: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

// Índices para listagens e relatórios (evitam varredura completa da coleção)
orderSchema.index({ createdAt: -1 });
orderSchema.index({ createdBy: 1, createdAt: -1 });
orderSchema.index({ status: 1, authorizedAt: -1 });
orderSchema.index({ 'items.productId': 1 });
orderSchema.index({ sectorId: 1 });
orderSchema.index({ 'returns.returnedAt': -1 });

module.exports = mongoose.model('Order', orderSchema);
