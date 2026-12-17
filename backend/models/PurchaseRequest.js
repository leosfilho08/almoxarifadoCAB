const mongoose = require('mongoose');

/**
 * Solicitação de compra: alguém do colégio pede para o almoxarifado comprar um item.
 * Antes de gravar, o sistema confere se já existe algo parecido no estoque (utils/solicitacaoCompra.js).
 *  - productId preenchido  → pedido de REPOSIÇÃO de um produto já cadastrado
 *  - productId vazio       → item NOVO (o solicitante confirmou que não é igual ao que já existe)
 */
const purchaseRequestSchema = new mongoose.Schema({
    number: { type: String, required: true, unique: true },               // SC-2026-0001
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, default: 'un', trim: true, maxlength: 20 },
    urgency: { type: String, enum: ['Baixa', 'Normal', 'Urgente'], default: 'Normal' },
    justification: { type: String, default: '', trim: true, maxlength: 1000 },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector', default: null },
    status: { type: String, enum: ['Pendente', 'Aprovada', 'Comprada', 'Recusada', 'Cancelada'], default: 'Pendente', index: true },
    // O que o sistema mostrou ao solicitante e o que ele decidiu (rastro para auditoria)
    similaresMostrados: [{ _id: false, productId: mongoose.Schema.Types.ObjectId, name: String, score: Number }],
    confirmouDiferente: { type: Boolean, default: false },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    decisionNote: { type: String, default: '', maxlength: 500 },
    purchasedAt: { type: Date },
}, { timestamps: true });

purchaseRequestSchema.index({ requestedBy: 1, createdAt: -1 });
purchaseRequestSchema.index({ createdAt: -1 });

module.exports = mongoose.model('PurchaseRequest', purchaseRequestSchema);
