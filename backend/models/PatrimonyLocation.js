const mongoose = require('mongoose');

const patrimonyLocationSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'O nome da localização é obrigatório'],
        unique: true,
        trim: true
    },
    description: {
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
// Sem isso, quando este sub-documento é populado (ex: Patrimony.location),
// código que lê `.id` diretamente recebe undefined.
patrimonyLocationSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

module.exports = mongoose.model('PatrimonyLocation', patrimonyLocationSchema);
