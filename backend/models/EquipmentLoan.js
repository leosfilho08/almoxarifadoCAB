const mongoose = require('mongoose');

/** Empréstimo de um bem (projetor, notebook, caixa de som...) com data para voltar. */
const equipmentLoanSchema = new mongoose.Schema({
    number: { type: String, required: true, unique: true },                     // EMP-2026-0001
    patrimonyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patrimony', required: true },
    tagNumber: { type: String, default: '' },
    name: { type: String, default: '' },
    borrowerName: { type: String, required: true, trim: true },
    borrowerContact: { type: String, trim: true, default: '' },
    purpose: { type: String, trim: true, default: '' },                          // onde/para quê
    lentAt: { type: Date, default: Date.now },
    dueAt: { type: Date, required: true },
    signature: { type: String, default: '' },
    lentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lentByName: { type: String, default: '' },
    open: { type: Boolean, default: true },
    returnedAt: { type: Date },
    returnedByName: { type: String, default: '' },                               // quem recebeu de volta
    returnNotes: { type: String, trim: true, default: '' },
    renewals: [{ from: Date, to: Date, at: Date, byName: String, _id: false }],
}, { timestamps: true });

// Um bem só pode estar emprestado uma vez por vez
equipmentLoanSchema.index({ patrimonyId: 1 }, { unique: true, partialFilterExpression: { open: true } });
equipmentLoanSchema.index({ open: 1, dueAt: 1 });

module.exports = mongoose.model('EquipmentLoan', equipmentLoanSchema);
