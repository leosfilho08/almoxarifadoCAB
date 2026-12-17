const mongoose = require('mongoose');

/**
 * Nota fiscal eletrônica destinada ao CNPJ da escola, trazida da Receita (Distribuição DF-e) ou buscada pela chave.
 * Começa como "resumo" (sem itens). Depois da ciência da operação, a Receita libera o XML completo,
 * e só então dá para dar entrada no estoque.
 */
const notaFiscalSchema = new mongoose.Schema({
    chave: { type: String, required: true, unique: true, match: /^\d{44}$/ },
    situacao: { type: String, enum: ['resumo', 'completa'], default: 'resumo' },
    status: { type: String, enum: ['Nova', 'Lançada', 'Ignorada', 'Cancelada'], default: 'Nova', index: true },
    emitenteCnpj: { type: String, default: '' },
    emitenteNome: { type: String, default: '' },
    numero: { type: String, default: '' },
    serie: { type: String, default: '' },
    emitidaEm: { type: Date },
    valor: { type: Number, default: 0 },
    xml: { type: String, default: '' },                  // procNFe completo (o arquivo oficial)
    nsu: { type: String, default: '' },
    cienciaEm: { type: Date },                           // quando a escola registrou a ciência da operação
    baixadaEm: { type: Date },                           // quando o XML completo chegou
    entryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductEntry' },
    origem: { type: String, enum: ['automatica', 'chave'], default: 'automatica' },
}, { timestamps: true });

notaFiscalSchema.index({ emitidaEm: -1 });

module.exports = mongoose.model('NotaFiscal', notaFiscalSchema);
