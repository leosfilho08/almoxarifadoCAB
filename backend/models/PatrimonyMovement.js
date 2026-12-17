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
    // Local (sala) de origem e destino — o bem pode mudar de sala sem mudar de setor
    originLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation' },
    destinationLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'PatrimonyLocation' },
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

module.exports = mongoose.model('PatrimonyMovement', patrimonyMovementSchema);
