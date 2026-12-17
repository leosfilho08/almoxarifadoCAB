const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },      // razão social
    tradeName: { type: String, trim: true, default: '' },    // nome fantasia
    cnpj: { type: String },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    // Endereço em uma linha (vem do XML da nota ou do CNPJ) — base do roteiro de compras no Google Maps/Waze
    address: { type: String, trim: true, default: '', maxlength: 300 },
    latitude: { type: Number, min: -90, max: 90 },     // opcional: deixa a rota mais precisa e permite ordenar pela proximidade
    longitude: { type: Number, min: -180, max: 180 },
    isActive: { type: Boolean, default: true, index: true },
});

supplierSchema.index({ cnpj: 1 });

module.exports = mongoose.model('Supplier', supplierSchema);
