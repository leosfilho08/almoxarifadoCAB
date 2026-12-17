/**
 * Conciliação pedido de compra × nota fiscal (funções puras, sem banco).
 *
 * Para cada produto pedido soma o que veio nas notas ligadas ao pedido (na unidade de estoque)
 * e compara quantidade e preço. Produto que veio na nota e não estava no pedido aparece à parte.
 */
const { perPack, isFractionable } = require('./stock');

const round = (n, c = 2) => Math.round(n * 10 ** c) / 10 ** c;
const idDe = (v) => String(v?._id || v?.id || v || '');
const EPS = 1e-9;
const TOLERANCIA_PRECO = 0.01;   // diferença de centavo não é divergência

/** Quantidade da linha da nota na unidade de estoque (fração vira embalagem). */
const emUnidadeDeEstoque = (item, produto) =>
    item.unitType === 'fraction' && isFractionable(produto) ? item.quantity / perPack(produto) : item.quantity;

/** Soma o que veio nas notas: { id → { quantidade, valor } }. */
const somarNotas = (notas, produtos) => {
    const m = new Map();
    for (const n of notas || []) for (const i of n.items || []) {
        const id = idDe(i.productId);
        const q = emUnidadeDeEstoque(i, produtos?.get(id) || i.productId);
        const a = m.get(id) || { quantidade: 0, valor: 0 };
        a.quantidade += q; a.valor += q * (i.price || 0);
        m.set(id, a);
    }
    return m;
};

/**
 * situacao: completo | parcial | nao_chegou | a_mais | fora_do_pedido
 * precoDiverge: o preço médio da nota difere do combinado no pedido
 */
const compararPedidoNota = (pedido, notas, produtos, nomes = new Map()) => {
    const vindo = somarNotas(notas, produtos);
    const linhas = [];
    let valorPedido = 0; let valorNota = 0;
    for (const it of pedido.items || []) {
        const id = idDe(it.productId);
        const v = vindo.get(id);
        const recebido = v ? round(v.quantidade, 3) : 0;
        const precoNota = v && v.quantidade > 0 ? round(v.valor / v.quantidade) : null;
        const situacao = recebido <= EPS ? 'nao_chegou' : recebido < it.quantity - EPS ? 'parcial' : recebido > it.quantity + EPS ? 'a_mais' : 'completo';
        valorPedido += it.quantity * (it.price || 0);
        if (v) valorNota += v.valor;
        linhas.push({
            productId: id, nome: nomes.get(id) || it.productId?.name || '', unidade: produtos?.get(id)?.unit || it.productId?.unit || '',
            pedido: it.quantity, recebido, diferenca: round(recebido - it.quantity, 3),
            precoPedido: round(it.price || 0), precoNota,
            precoDiverge: precoNota != null && Math.abs(precoNota - (it.price || 0)) >= TOLERANCIA_PRECO,
            situacao,
        });
        vindo.delete(id);
    }
    for (const [id, v] of vindo) {   // veio na nota, não estava no pedido
        valorNota += v.valor;
        linhas.push({
            productId: id, nome: nomes.get(id) || '', unidade: produtos?.get(id)?.unit || '', pedido: 0, recebido: round(v.quantidade, 3), diferenca: round(v.quantidade, 3),
            precoPedido: 0, precoNota: v.quantidade > 0 ? round(v.valor / v.quantidade) : null, precoDiverge: false, situacao: 'fora_do_pedido',
        });
    }
    const doPedido = linhas.filter((l) => l.situacao !== 'fora_do_pedido');
    return {
        linhas,
        resumo: {
            valorPedido: round(valorPedido), valorNota: round(valorNota),
            completos: doPedido.filter((l) => l.situacao === 'completo' || l.situacao === 'a_mais').length,
            pendentes: doPedido.filter((l) => l.situacao === 'nao_chegou' || l.situacao === 'parcial').length,
            comDiferencaDePreco: linhas.filter((l) => l.precoDiverge).length,
            foraDoPedido: linhas.filter((l) => l.situacao === 'fora_do_pedido').length,
        },
    };
};

/**
 * Status do pedido conforme o que já chegou. Rascunho e Cancelado não mudam sozinhos.
 * Sem nenhuma nota ligada, o pedido enviado volta a "Enviado".
 */
const statusPeloRecebido = (statusAtual, linhas) => {
    if (statusAtual === 'Rascunho' || statusAtual === 'Cancelado') return statusAtual;
    const doPedido = linhas.filter((l) => l.situacao !== 'fora_do_pedido');
    if (doPedido.length && doPedido.every((l) => l.situacao === 'completo' || l.situacao === 'a_mais')) return 'Recebido';
    if (doPedido.some((l) => l.recebido > EPS)) return 'Parcial';
    return 'Enviado';
};

/** Quantas notas candidatas casam com o pedido (quantos produtos do pedido aparecem nela). */
const quantosCasam = (pedido, nota) => {
    const ids = new Set((pedido.items || []).map((i) => idDe(i.productId)));
    return (nota.items || []).filter((i) => ids.has(idDe(i.productId))).length;
};

module.exports = { compararPedidoNota, statusPeloRecebido, quantosCasam, emUnidadeDeEstoque };
