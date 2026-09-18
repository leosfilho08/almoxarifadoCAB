const mongoose = require('mongoose');

const productEntryItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
}, { _id: false });

const productEntrySchema = new mongoose.Schema({
    invoiceNumber: { type: String, required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    issueDate: { type: Date, required: true },
    items: [productEntryItemSchema],
    notes: { type: String },
    discount: { type: Number, default: 0 },
    registeredByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

// Garante que a combinação de NF e fornecedor seja única
productEntrySchema.index({ invoiceNumber: 1, supplierId: 1 }, { unique: true });
productEntrySchema.index({ issueDate: -1 });
productEntrySchema.index({ 'items.productId': 1 });

module.exports = mongoose.model('ProductEntry', productEntrySchema);
