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
    category: { type: String, enum: ['Uso/Consumo', 'Suprimentos', 'Bens'], default: 'Uso/Consumo', index: true },
    status: { type: String, enum: ['Pendente', 'Aprovada', 'Comprada', 'Chegou', 'Retirada', 'Recusada', 'Cancelada'], default: 'Pendente', index: true },
    // O que o sistema mostrou ao solicitante e o que ele decidiu (rastro para auditoria)
    similaresMostrados: [{ _id: false, productId: mongoose.Schema.Types.ObjectId, name: String, score: Number }],
    confirmouDiferente: { type: Boolean, default: false },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    decisionNote: { type: String, default: '', maxlength: 500 },
    purchasedAt: { type: Date },
    // Compra: online (com previsão de chegada) ou física
    purchaseMode: { type: String, enum: ['online', 'fisica', null], default: null },
    store: { type: String, default: '', trim: true, maxlength: 160 },            // loja, site ou fornecedor
    trackingCode: { type: String, default: '', trim: true, maxlength: 80 },     // código de rastreio / nº do pedido na loja
    expectedArrival: { type: Date, default: null },
    purchaseNote: { type: String, default: '', trim: true, maxlength: 500 },
    arrivedAt: { type: Date },
    pickedUpAt: { type: Date },
    // Andamento: cada mudança de situação (e de previsão) fica registrada
    history: [{ _id: false, status: String, kind: { type: String, default: 'status' }, at: { type: Date, default: Date.now }, by: mongoose.Schema.Types.ObjectId, byName: String, note: { type: String, default: '' } }],
}, { timestamps: true });

purchaseRequestSchema.index({ requestedBy: 1, createdAt: -1 });
purchaseRequestSchema.index({ createdAt: -1 });
purchaseRequestSchema.index({ status: 1, updatedAt: -1 });

module.exports = mongoose.model('PurchaseRequest', purchaseRequestSchema);
