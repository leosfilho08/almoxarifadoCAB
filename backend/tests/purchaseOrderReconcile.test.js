const { test, describe } = require('node:test');
const assert = require('node:assert');
const { compararPedidoNota, statusPeloRecebido, quantosCasam } = require('../utils/purchaseOrderReconcile');

const papel = { _id: 'p1', name: 'Papel A4', unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50 };
const cola = { _id: 'p2', name: 'Cola', unit: 'Unidade', unitsPerPack: 1 };
const prods = new Map([['p1', papel], ['p2', cola], ['p3', { _id: 'p3', name: 'Caneta', unit: 'Caixa' }]]);
const pedido = { items: [{ productId: 'p1', quantity: 10, price: 20 }, { productId: 'p2', quantity: 5, price: 3 }] };
const nota = (items) => ({ items });
const linha = (r, id) => r.linhas.find((l) => l.productId === id);

describe('Conciliação pedido × nota', () => {
    test('nota igual ao pedido: tudo completo, sem divergência', () => {
        const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 10, price: 20 }, { productId: 'p2', quantity: 5, price: 3 }])], prods);
        assert.deepStrictEqual(r.linhas.map((l) => l.situacao), ['completo', 'completo']);
        assert.strictEqual(r.resumo.pendentes, 0);
        assert.strictEqual(r.resumo.comDiferencaDePreco, 0);
        assert.strictEqual(r.resumo.valorNota, 215);
    });
    test('veio menos: parcial e o que não veio fica pendente', () => {
        const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 6, price: 20 }])], prods);
        assert.strictEqual(linha(r, 'p1').situacao, 'parcial');
        assert.strictEqual(linha(r, 'p1').diferenca, -4);
        assert.strictEqual(linha(r, 'p2').situacao, 'nao_chegou');
        assert.strictEqual(r.resumo.pendentes, 2);
    });
    test('duas notas somam: a segunda completa o pedido', () => {
        const r = compararPedidoNota(pedido, [
            nota([{ productId: 'p1', quantity: 6, price: 20 }]),
            nota([{ productId: 'p1', quantity: 4, price: 20 }, { productId: 'p2', quantity: 5, price: 3 }]),
        ], prods);
        assert.deepStrictEqual(r.linhas.map((l) => l.situacao), ['completo', 'completo']);
    });
    test('preço da nota diferente do combinado é sinalizado; centavo de arredondamento não', () => {
        const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 10, price: 22.5 }, { productId: 'p2', quantity: 5, price: 3.004 }])], prods);
        assert.strictEqual(linha(r, 'p1').precoDiverge, true);
        assert.strictEqual(linha(r, 'p2').precoDiverge, false);
        assert.strictEqual(r.resumo.comDiferencaDePreco, 1);
    });
    test('preço médio ponderado quando duas notas têm preços diferentes', () => {
        const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 5, price: 20 }]), nota([{ productId: 'p1', quantity: 5, price: 24 }])], prods);
        assert.strictEqual(linha(r, 'p1').precoNota, 22);
    });
    test('veio mais que o pedido: a_mais; produto fora do pedido aparece à parte', () => {
        const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 12, price: 20 }, { productId: 'p3', quantity: 2, price: 9 }])], prods);
        assert.strictEqual(linha(r, 'p1').situacao, 'a_mais');
        assert.strictEqual(linha(r, 'p3').situacao, 'fora_do_pedido');
        assert.strictEqual(r.resumo.foraDoPedido, 1);
    });
    test('nota em fração (folhas) é convertida para pacotes', () => {
        const r = compararPedidoNota({ items: [{ productId: 'p1', quantity: 2, price: 20 }] }, [nota([{ productId: 'p1', quantity: 100, unitType: 'fraction', price: 20 }])], prods);
        assert.strictEqual(linha(r, 'p1').recebido, 2);
        assert.strictEqual(linha(r, 'p1').situacao, 'completo');
    });
});

test('traz a unidade de estoque do produto na linha', () => {
    const r = compararPedidoNota(pedido, [nota([{ productId: 'p1', quantity: 10, price: 20 }, { productId: 'p3', quantity: 1, price: 1 }])], prods);
    assert.strictEqual(linha(r, 'p1').unidade, 'Pacote');
    assert.strictEqual(linha(r, 'p3').unidade, 'Caixa');
});

describe('Status do pedido pelo recebido', () => {
    const l = (...s) => s.map((situacao) => ({ situacao, recebido: situacao === 'nao_chegou' ? 0 : 1 }));
    test('tudo completo = Recebido; algo chegou = Parcial; nada = volta a Enviado', () => {
        assert.strictEqual(statusPeloRecebido('Enviado', l('completo', 'a_mais')), 'Recebido');
        assert.strictEqual(statusPeloRecebido('Enviado', l('completo', 'nao_chegou')), 'Parcial');
        assert.strictEqual(statusPeloRecebido('Parcial', l('nao_chegou', 'nao_chegou')), 'Enviado');
    });
    test('rascunho e cancelado não mudam sozinhos', () => {
        assert.strictEqual(statusPeloRecebido('Rascunho', l('completo')), 'Rascunho');
        assert.strictEqual(statusPeloRecebido('Cancelado', l('completo')), 'Cancelado');
    });
    test('produto fora do pedido não conta para completar', () => {
        assert.strictEqual(statusPeloRecebido('Enviado', l('completo', 'fora_do_pedido')), 'Recebido');
    });
});

test('quantosCasam conta os produtos do pedido que aparecem na nota', () => {
    assert.strictEqual(quantosCasam(pedido, nota([{ productId: 'p1' }, { productId: 'p3' }])), 1);
    assert.strictEqual(quantosCasam(pedido, nota([{ productId: 'p3' }])), 0);
});
