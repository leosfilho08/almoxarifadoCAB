const mongoose = require('mongoose');

/** Chamado de manutenção de um bem: do defeito relatado até a conclusão, com custo e histórico de andamento. */
const STATUS = ['Aberto', 'Em andamento', 'Aguardando peça', 'Concluído', 'Cancelado'];
const ABERTOS = ['Aberto', 'Em andamento', 'Aguardando peça'];

const updateSchema = new mongoose.Schema({
    text: { type: String, trim: true, default: '' },
    status: { type: String, enum: STATUS },
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '' },
    at: { type: Date, default: Date.now },
}, { _id: false });

const maintenanceSchema = new mongoose.Schema({
    patrimonyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patrimony', required: true, index: true },
    tagNumber: { type: String, default: '' },
    bemName: { type: String, default: '' },                 // guarda o nome: o chamado continua legível se o bem mudar/for excluído
    problem: { type: String, required: [true, 'Descreva o problema.'], trim: true, maxlength: 1000 },
    kind: { type: String, enum: ['Corretiva', 'Preventiva'], default: 'Corretiva' },
    status: { type: String, enum: STATUS, default: 'Aberto', index: true },
    previousStatus: { type: String, default: 'Ativo' },     // situação do bem antes do chamado (volta ao concluir)
    provider: { type: String, trim: true, default: '' },    // prestador / assistência
    expectedDate: { type: Date },
    cost: { type: Number, min: 0, default: 0 },
    resolution: { type: String, trim: true, default: '' },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    openedByName: { type: String, default: '' },
    closedAt: { type: Date },
    updates: { type: [updateSchema], default: [] },
}, { timestamps: true });

maintenanceSchema.index({ createdAt: -1 });

module.exports = mongoose.model('PatrimonyMaintenance', maintenanceSchema);
module.exports.STATUS = STATUS;
module.exports.ABERTOS = ABERTOS;
