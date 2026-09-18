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

module.exports = mongoose.model('PatrimonyLocation', patrimonyLocationSchema);
