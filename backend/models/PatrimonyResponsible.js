const mongoose = require('mongoose');

const patrimonyResponsibleSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'O nome do responsável é obrigatório'],
        unique: true,
        trim: true
    },
    email: {
        type: String,
        trim: true
    },
    phone: {
        type: String,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Transforma o _id para id e remove campos desnecessários no output JSON.
// Sem isso, quando este sub-documento é populado (ex: Patrimony.responsible,
// PatrimonySector.responsibleManager), código que lê `.id` diretamente
// recebe undefined.
patrimonyResponsibleSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

module.exports = mongoose.model('PatrimonyResponsible', patrimonyResponsibleSchema);
