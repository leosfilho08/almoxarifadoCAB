/**
 * "Uso e consumo": compra que entra e sai no mesmo ato, só para controle.
 * (Nos ERPs: entrada para consumo direto / centro de custo — não passa pelo estoque.)
 *
 *  - O item marcado `destino: 'consumo'` registra a compra normalmente (fornecedor, NF, preço),
 *    mas NÃO altera o saldo do produto: o Kardex mostra a ENTRADA e a SAÍDA "Consumo direto".
 *  - O setor que consumiu é obrigatório; responsável e motivo são opcionais.
 */
const mongoose = require('mongoose');

const ehConsumo = (item) => item?.destino === 'consumo';
/** Itens que realmente entram no estoque (os de consumo direto ficam de fora das contas de saldo). */
const soEstoque = (items) => (items || []).filter((i) => !ehConsumo(i));
const temConsumo = (items) => (items || []).some(ehConsumo);

const erro = (mensagem) => Object.assign(new Error(mensagem), { statusCode: 400, status: 400 });

/**
 * Confere e limpa os dados do consumo direto de uma entrada.
 * Devolve `consumo` normalizado (ou undefined quando nenhum item é de consumo).
 */
const normalizarConsumo = async (items, consumo) => {
    if (!temConsumo(items)) return undefined;
    const setor = String(consumo?.sectorId || '');
    if (!/^[a-f0-9]{24}$/i.test(setor)) throw erro('Informe o setor que consumiu os itens marcados como "Uso e consumo".');
    const Sector = mongoose.model('Sector');
    if (!(await Sector.exists({ _id: setor }))) throw erro('O setor informado para o consumo não existe.');
    const data = consumo?.data ? new Date(consumo.data) : null;
    return {
        sectorId: setor,
        responsavel: String(consumo?.responsavel || '').trim().slice(0, 120),
        motivo: String(consumo?.motivo || '').trim().slice(0, 300),
        ...(data && !isNaN(data.getTime()) ? { data } : {}),
    };
};

module.exports = { ehConsumo, soEstoque, temConsumo, normalizarConsumo };
