const mongoose = require('mongoose');

/**
 * Linha do tempo do bem: tudo o que aconteceu com ele, por qualquer caminho
 * (cadastro, edição, movimentação, manutenção, inventário, foto, baixa).
 * É um registro APENAS de acréscimo: não se edita nem se apaga um evento.
 */
const TIPOS = ['cadastro', 'localizacao', 'responsavel', 'situacao', 'edicao', 'movimentacao', 'manutencao', 'inventario', 'foto', 'baixa', 'emprestimo'];

const patrimonyEventSchema = new mongoose.Schema({
    patrimonyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patrimony', required: true, index: true },
    tagNumber: { type: String, default: '' },                 // guarda o tombamento: o histórico sobrevive a exclusão do bem
    type: { type: String, enum: TIPOS, required: true },
    description: { type: String, required: true },
    changes: { type: Object, default: undefined },            // { campo: { de, para } }
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '' },
    refModel: { type: String, default: '' },                  // PatrimonyMovement | PatrimonyMaintenance | PatrimonyInventory
    refId: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

patrimonyEventSchema.index({ patrimonyId: 1, createdAt: -1 });

module.exports = mongoose.model('PatrimonyEvent', patrimonyEventSchema);
module.exports.TIPOS = TIPOS;
