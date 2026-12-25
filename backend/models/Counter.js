const mongoose = require('mongoose');

/** Sequências numéricas (ex.: número do pedido). Incremento atômico com $inc. */
const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
}, { versionKey: false });

module.exports = mongoose.model('Counter', counterSchema);
