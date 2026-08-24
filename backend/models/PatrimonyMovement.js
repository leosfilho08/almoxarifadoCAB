const mongoose = require('mongoose');

const patrimonyMovementSchema = new mongoose.Schema({
    patrimonyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Patrimony',
        required: true
    },
    originSector: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PatrimonySector',
        required: true
    },
    destinationSector: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PatrimonySector',
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 1
    },
    requestedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    authorizedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    status: {
        type: String,
        enum: ['Pendente', 'Autorizado', 'Negado', 'Cancelado'],
        default: 'Pendente'
    },
    reason: {
        type: String,
        trim: true
    },
    authorizedAt: {
        type: Date
    }
}, {
    timestamps: true
});

// Transforma o _id para id e remove campos desnecessários no output JSON,
// consistente com os demais models (evita _id cru chegando no frontend).
patrimonyMovementSchema.set('toJSON', {
    transform: (document, returnedObject) => {
        returnedObject.id = returnedObject._id.toString();
        delete returnedObject._id;
        delete returnedObject.__v;
    }
});

module.exports = mongoose.model('PatrimonyMovement', patrimonyMovementSchema);
