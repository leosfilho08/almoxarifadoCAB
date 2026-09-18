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
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('PatrimonySector', patrimonySectorSchema);
