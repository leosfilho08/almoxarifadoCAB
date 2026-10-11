const mongoose = require('mongoose');

const crypto = require('crypto');

/** Código curto e aleatório usado no QR Code de solicitação do setor. */
const novoToken = () => crypto.randomBytes(6).toString('base64url');

const sectorSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
    // Pedido por QR Code, sem login (cartaz fixado no setor)
    requestToken: { type: String, default: novoToken, index: true },
    allowPublicRequests: { type: Boolean, default: true },
    // Orçamento mensal de material (R$). Vazio = sem orçamento definido.
    monthlyBudget: { type: Number, min: 0 },
});

sectorSchema.statics.novoToken = novoToken;


const Sector = mongoose.model('Sector', sectorSchema);

module.exports = Sector;