/**
 * "Compra rápida": compra pequena lançada já dando baixa para um setor (e, se quiser, uma pessoa).
 * É o "uso e consumo" sem a burocracia da nota: o número da nota e o fornecedor são opcionais.
 *
 *  - Todos os itens são de consumo direto: o saldo do estoque não muda; Kardex, relatórios e gasto do setor contam.
 *  - Sem número de nota, o sistema cria um (CR-AAAAMMDD-001...) para a compra ter identificação.
 *  - Sem fornecedor, usa o fornecedor "Compra rápida (sem fornecedor)", criado automaticamente.
 */
const mongoose = require('mongoose');

const NOME_FORNECEDOR = 'Compra rápida (sem fornecedor)';

const fornecedorPadrao = async () => {
    const Supplier = mongoose.model('Supplier');
    const existente = await Supplier.findOne({ name: NOME_FORNECEDOR });
    if (existente) return existente._id;
    const novo = await Supplier.create({ name: NOME_FORNECEDOR, contactPerson: '-', phone: '-', email: 'compra-rapida@gap.local' });
    return novo._id;
};

const ymd = (d) => { const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}${p(x.getMonth() + 1)}${p(x.getDate())}`; };

/** Próximo número livre do dia: CR-20261216-001, -002... */
const proximoNumero = async (data = new Date()) => {
    const ProductEntry = mongoose.model('ProductEntry');
    const prefixo = `CR-${ymd(data)}-`;
    let n = (await ProductEntry.countDocuments({ invoiceNumber: new RegExp(`^${prefixo}`) })) + 1;
    for (;;) {
        const numero = `${prefixo}${String(n).padStart(3, '0')}`;
        if (!(await ProductEntry.exists({ invoiceNumber: numero }))) return numero;
        n++;
    }
};

const comoConsumo = (items) => (Array.isArray(items) ? items.map((i) => ({ ...i, destino: 'consumo' })) : items);

/** Rótulo do documento nas telas e relatórios. */
const rotuloDocumento = (e) => (e?.compraRapida ? `Compra rápida ${e.invoiceNumber}` : `NF ${e?.invoiceNumber}`);

/** Completa o que a compra rápida dispensa (número e fornecedor) e marca os itens como consumo. */
const completar = async (dados, atual = {}) => ({
    ...dados,
    compraRapida: true,
    items: comoConsumo(dados.items),
    documentType: 'Manual',
    invoiceNumber: String(dados.invoiceNumber || atual.invoiceNumber || '').trim() || await proximoNumero(dados.issueDate),
    supplierId: dados.supplierId || atual.supplierId || await fornecedorPadrao(),
});

module.exports = { NOME_FORNECEDOR, fornecedorPadrao, proximoNumero, comoConsumo, rotuloDocumento, completar };
