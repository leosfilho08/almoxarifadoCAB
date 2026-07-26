const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    unit: { type: String, required: true },
    price: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
});

// Adiciona um índice de texto para otimizar buscas por nome
productSchema.index({ name: 'text', description: 'text' });

// Nome único apenas entre produtos ativos: evita duplicados no catálogo em
// uso sem impedir recriar um nome que só existe em um produto desativado
// (soft delete) por já estar vinculado a pedidos/entradas antigas.
productSchema.index({ name: 1 }, { unique: true, partialFilterExpression: { isActive: true } });

// Transforma o _id para id e remove campos desnecessários no output JSON
productSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const Product = mongoose.model('Product', productSchema);

module.exports = Product;