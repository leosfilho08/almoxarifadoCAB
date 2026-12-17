const mongoose = require('mongoose');

/**
 * Local físico de guarda do almoxarifado: armário, prateleira, gaveta, caixa...
 * O produto aponta para ele (Product.storageLocation). O QR Code da etiqueta usa o id do local,
 * por isso nunca muda — o conteúdo da página é sempre o que está cadastrado naquele momento.
 */
const KINDS = ['Armário', 'Prateleira', 'Gaveta', 'Estante', 'Caixa', 'Outro'];

const storageLocationSchema = new mongoose.Schema({
    name: { type: String, required: [true, 'O nome do local é obrigatório'], trim: true, maxlength: 60 },
    kind: { type: String, enum: KINDS, default: 'Armário' },
    note: { type: String, trim: true, maxlength: 200, default: '' },   // ex.: "Corredor 2, lado esquerdo"
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

storageLocationSchema.index({ name: 1 });

module.exports = mongoose.model('StorageLocation', storageLocationSchema);
module.exports.KINDS = KINDS;
