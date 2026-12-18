const test = require('node:test');
const assert = require('node:assert');
const { montarMaterial, montarCompra, montarSolicitacoes, situacaoMaterial } = require('../utils/pedidosDoProduto');

const P = 'a'.repeat(24); const OUTRO = 'b'.repeat(24);

test('pedido de material: soma só o produto pedido, separa fração e mostra setor, solicitante e devolução', () => {
    const [m] = montarMaterial(P, [{
        _id: 'c'.repeat(18) + 'abc123', createdAt: new Date('2026-12-01'), status: 'Autorizado', deliveredAt: new Date('2026-12-02'), origin: 'qr', requesterName: 'Maria Souza',
        sectorId: { name: 'Secretaria' },
        items: [{ productId: P, quantity: 2, unitType: 'pack' }, { productId: OUTRO, quantity: 9 }, { productId: P, quantity: 5, unitType: 'fraction' }],
        returns: [{ items: [{ productId: P, quantity: 1, unitType: 'pack' }, { productId: OUTRO, quantity: 4 }] }],
    }]);
    assert.deepStrictEqual({ q: m.quantidade, f: m.quantidadeFracionada, d: m.devolvida, s: m.situacao, set: m.setor, sol: m.solicitante, prot: m.protocolo, o: m.origem },
        { q: 2, f: 5, d: 1, s: 'Entregue', set: 'Secretaria', sol: 'Maria Souza', prot: 'ABC123', o: 'QR do setor' });
});
test('situação do pedido de material vai do mais avançado para o mais simples', () => {
    assert.strictEqual(situacaoMaterial({ status: 'Negado', deliveredAt: new Date() }), 'Negado');
    assert.strictEqual(situacaoMaterial({ status: 'Autorizado', deliveredAt: new Date(), receipt: { confirmedAt: new Date() } }), 'Recebido');
    assert.strictEqual(situacaoMaterial({ status: 'Autorizado' }), 'Autorizado');
    assert.strictEqual(situacaoMaterial({ status: 'Pendente' }), 'Pendente');
});
test('pedido de compra mostra fornecedor, quantidade, preço e quanto já chegou', () => {
    const [c] = montarCompra(P, [{ _id: '1', number: 'PC-2026-0003', status: 'Parcial', createdAt: new Date(), supplierId: { name: 'Papelaria X', tradeName: 'PX' },
        items: [{ productId: OUTRO, quantity: 1 }, { productId: P, quantity: 10, price: 4.5, receivedQuantity: 6 }] }]);
    assert.deepStrictEqual({ n: c.numero, f: c.fornecedor, q: c.quantidade, p: c.preco, r: c.recebido }, { n: 'PC-2026-0003', f: 'PX', q: 10, p: 4.5, r: 6 });
});
test('solicitação de compra traz número, urgência, setor e quem pediu', () => {
    const [s] = montarSolicitacoes([{ _id: '2', number: 'SC-2026-0001', status: 'Pendente', urgency: 'Urgente', quantity: 3, unit: 'cx', sectorId: { name: 'TI' }, requestedBy: { name: 'Léo' }, createdAt: new Date() }]);
    assert.deepStrictEqual({ n: s.numero, u: s.urgencia, q: s.quantidade, un: s.unidade, set: s.setor, por: s.solicitante }, { n: 'SC-2026-0001', u: 'Urgente', q: 3, un: 'cx', set: 'TI', por: 'Léo' });
});
