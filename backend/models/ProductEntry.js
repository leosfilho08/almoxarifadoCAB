const mongoose = require('mongoose');

const productEntryItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 0.01 },
    price: { type: Number, required: true, min: 0 },
}, { _id: false });

const productEntrySchema = new mongoose.Schema({
    invoiceNumber: { type: String, required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    issueDate: { type: Date, required: true },
    items: [productEntryItemSchema],
    notes: { type: String },
    discount: { type: Number, min: 0, default: 0 },
    freight: { type: Number, min: 0, default: 0 },
    registeredByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

// Garante que a combinação de NF e fornecedor seja única
productEntrySchema.index({ invoiceNumber: 1, supplierId: 1 }, { unique: true });

// Transforma o _id para id e remove campos desnecessários no output JSON
productEntrySchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const ProductEntry = mongoose.model('ProductEntry', productEntrySchema);

module.exports = ProductEntry;