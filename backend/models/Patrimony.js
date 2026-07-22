const mongoose = require('mongoose');

const patrimonySchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, required: true },
    tagNumber: { type: String, required: true, unique: true }, // Tombamento
    quantity: { type: Number, required: true, default: 1, min: 0 },
    sector: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonySector', required: true },
    location: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation', required: false },
    responsible: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyResponsible', required: false },
    status: { 
        type: String, 
        enum: ['Ativo', 'Inativo', 'Manutenção', 'Baixado'], 
        default: 'Ativo' 
    },
    acquisitionDate: { type: Date, required: true },
    value: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

// Adiciona um índice de texto para buscas
patrimonySchema.index({ name: 'text', tagNumber: 'text', description: 'text' });

// Transforma o _id para id no output JSON
patrimonySchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

const Patrimony = mongoose.model('Patrimony', patrimonySchema);

module.exports = Patrimony;
