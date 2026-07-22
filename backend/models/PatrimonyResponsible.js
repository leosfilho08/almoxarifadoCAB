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

module.exports = mongoose.model('PatrimonyResponsible', patrimonyResponsibleSchema);
