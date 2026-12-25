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
    // Número sequencial (1, 2, 3...) para falar no balcão — atribuído automaticamente na criação
    number: { type: Number },
    sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector', required: true },
    items: [orderItemSchema],
    status: {
        type: String,
        enum: ['Pendente', 'Autorizado', 'Negado', 'Cancelado'],
        default: 'Pendente',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // vazio quando o pedido vem pelo QR do setor
    // Pedido feito pelo QR do setor (sem login)
    origin: { type: String, enum: ['sistema', 'qr'], default: 'sistema' },
    requesterName: { type: String, trim: true, default: '' },
    requesterContact: { type: String, trim: true, default: '' },
    authorizedAt: { type: Date },
    deniedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelReason: { type: String, default: '' },
    denialReason: { type: String, default: '' },          // motivo (ex.: reserva expirada)
    reservationExpiredAt: { type: Date },
    authorizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deniedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    comments: { type: String, default: '' },
    itemsUpdatedAt: { type: Date },
    // ── Entrega e recebimento (substitui a assinatura em papel) ──────────────
    // Como o estoque foi tratado neste pedido:
    //  'reserva'            → autorizado reserva; a baixa acontece na entrega (padrão atual)
    //  'baixa_na_aprovacao' → pedidos antigos, que já tiveram baixa ao serem autorizados
    stockMode: { type: String, enum: ['reserva', 'baixa_na_aprovacao'] },
    stockReleasedAt: { type: Date },   // quando saiu de fato do estoque (baixa)
    deliveredAt: { type: Date },
    deliveredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },   // quem entregou no balcão
    receiptToken: { type: String, index: true },                          // link/QR de confirmação do solicitante
    receipt: {
        confirmedAt: { type: Date },
        confirmedByName: { type: String, trim: true, default: '' },
        confirmedByUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        method: { type: String, enum: ['qr', 'assinatura', 'balcao'], default: undefined },
        signature: { type: String, default: '' },   // rabisco da assinatura (imagem), quando houver
        ip: { type: String, default: '' },
        userAgent: { type: String, default: '' },
    },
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
orderSchema.index({ number: -1 });

// Todo pedido novo (pelo sistema ou pelo QR do setor) recebe o próximo número da sequência
orderSchema.pre('save', async function atribuirNumero() {
    if (this.isNew && !this.number) {
        const { nextOrderNumber } = require('../utils/orderNumber');
        this.number = await nextOrderNumber();
    }
});

module.exports = mongoose.model('Order', orderSchema);
