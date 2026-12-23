const mongoose = require('mongoose');

const patrimonySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    tagNumber: { type: String, required: true, unique: true, trim: true }, // Tombamento / Etiqueta
    quantity: { type: Number, required: true, default: 1, min: 0 },
    sector: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonySector', required: true },
    location: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation', required: false },
    responsible: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyResponsible', required: false },
    status: {
        type: String,
        enum: ['Ativo', 'Inativo', 'Manutenção', 'Baixado'],
        default: 'Ativo',
    },
    acquisitionDate: { type: Date, required: true },
    value: { type: Number, min: 0, default: 0 },
    // Campos vindos da planilha / Ficha de Identificação do Setor
    classification: { type: String, trim: true, default: '' }, // Classificação contábil
    warrantyUntil: { type: Date, default: null },   // fim da garantia
    invoiceNumber: { type: String, trim: true, default: '' },  // Nota fiscal
    notes: { type: String, default: '' },                      // Termo de baixa / observações
    // Foto do bem (600×600 + miniatura), no mesmo armazenamento das fotos de produto
    photo: {
        url: { type: String, default: '' },
        thumbUrl: { type: String, default: '' },
        source: { type: String, default: '' },
        sizeKB: { type: Number },
        updatedAt: { type: Date },
    },
    labelPrintedAt: { type: Date },    // última vez que a plaqueta (etiqueta adesiva) deste bem foi impressa
    lastCheckedAt: { type: Date },     // última vez que o bem foi conferido fisicamente (inventário por sala)
    isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

patrimonySchema.index({ name: 'text', tagNumber: 'text', description: 'text' });
patrimonySchema.index({ sector: 1 });
patrimonySchema.index({ location: 1 });
patrimonySchema.index({ status: 1 });

module.exports = mongoose.model('Patrimony', patrimonySchema);
