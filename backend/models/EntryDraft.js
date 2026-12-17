const mongoose = require('mongoose');

const draftItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, default: 1, min: 0 },
    price: { type: Number, default: 0, min: 0 },
    unitType: { type: String, enum: ['pack', 'fraction'], default: 'pack' },
    storageLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'StorageLocation' },
    destino: { type: String, enum: ['estoque', 'consumo'], default: 'estoque' },   // "uso e consumo" não pode voltar como estoque
}, { _id: false });

/**
 * Rascunho de nota lançada à mão: guarda o que já foi preenchido para continuar depois,
 * mesmo que a pessoa saia da tela, feche o navegador ou continue em outro computador.
 * Tudo é opcional: um rascunho pode ter só o fornecedor, ou só alguns itens.
 */
const entryDraftSchema = new mongoose.Schema({
    invoiceNumber: { type: String, default: '' },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
    issueDate: { type: String, default: '' },          // AAAA-MM-DD, como está no campo da tela
    notes: { type: String, default: '' },
    discount: { type: Number, default: 0, min: 0 },
    documentTotal: { type: Number, min: 0 },           // total impresso no documento (conferência)
    accessKey: { type: String, default: '' },
    documentType: { type: String, enum: ['NF-e', 'NFC-e', 'Cupom', 'Manual'], default: 'Manual' },
    items: { type: [draftItemSchema], default: [] },
    compraRapida: { type: Boolean, default: false },
    consumo: { sectorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector' }, responsavel: { type: String, default: '' }, motivo: { type: String, default: '' }, data: { type: String, default: '' } },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

entryDraftSchema.index({ updatedAt: -1 });

module.exports = mongoose.model('EntryDraft', entryDraftSchema);
