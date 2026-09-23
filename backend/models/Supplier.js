const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },      // razão social
    tradeName: { type: String, trim: true, default: '' },    // nome fantasia
    cnpj: { type: String },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
});

supplierSchema.index({ cnpj: 1 });

module.exports = mongoose.model('Supplier', supplierSchema);
