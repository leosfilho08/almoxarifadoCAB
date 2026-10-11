const mongoose = require('mongoose');

/**
 * Regra de depreciação por classificação contábil (método linear).
 * Valores iniciais são as taxas usuais; a contabilidade do colégio deve confirmar.
 */
const depreciationRuleSchema = new mongoose.Schema({
    classification: { type: String, required: true, unique: true, trim: true },
    annualRate: { type: Number, required: true, min: 0, max: 100 },     // % ao ano
    residualPercent: { type: Number, default: 0, min: 0, max: 100 },    // % que não se deprecia
}, { timestamps: true });

module.exports = mongoose.model('DepreciationRule', depreciationRuleSchema);
