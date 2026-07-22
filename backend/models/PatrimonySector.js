const mongoose = require('mongoose');

const patrimonySectorSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'O nome do setor é obrigatório'],
        unique: true,
        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    responsibleManager: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PatrimonyResponsible',
        required: false
    },
    administrativeManager: {
        type: String,
        trim: true
    },
    environmentPhoto: {
        type: String
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('PatrimonySector', patrimonySectorSchema);
