const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    unit: { type: String, required: true },
    price: { type: Number, min: 0, default: 0 },
    // Retirada fracionada (ex.: unit "Pacote", fractionUnit "Folha", unitsPerPack 50)
    barcode: { type: String, trim: true, default: '' }, // EAN/GTIN — permite lançar com leitor de código de barras
    fractionUnit: { type: String, trim: true, default: '' },
    unitsPerPack: { type: Number, min: 1, default: 1 },
    looseQuantity: { type: Number, min: 0, default: 0 }, // frações avulsas de embalagens abertas
    // Estoque mínimo (ponto de reposição). null = usa o limite padrão das configurações
    minStock: { type: Number, min: 0, default: null },
    isActive: { type: Boolean, default: true, index: true },
});

productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ name: 1 });
productSchema.index({ category: 1 });
productSchema.index({ barcode: 1 });

module.exports = mongoose.model('Product', productSchema);
