const { test, describe } = require('node:test');
const assert = require('node:assert');
const { limpar, vazio } = require('../controllers/entryDraftController');

describe('Rascunho de nota: o que vale guardar', () => {
    test('rascunho sem nada preenchido é vazio', () => {
        assert.strictEqual(vazio(limpar({})), true);
        assert.strictEqual(vazio(limpar({ items: [], invoiceNumber: '', issueDate: '2026-11-26', documentType: 'Manual' })), true);
    });
    test('qualquer dado já justifica guardar: número, fornecedor, item, total do documento, observação', () => {
        assert.strictEqual(vazio(limpar({ invoiceNumber: '123' })), false);
        assert.strictEqual(vazio(limpar({ supplierId: '6b0462f44b2abffe7929d599' })), false);
        assert.strictEqual(vazio(limpar({ items: [{ productId: '6b0462f44b2abffe7929d599', quantity: 2, price: 3 }] })), false);
        assert.strictEqual(vazio(limpar({ documentTotal: 55.9 })), false);
        assert.strictEqual(vazio(limpar({ notes: 'conferir' })), false);
    });
    test('a data de hoje sozinha não conta (ela já vem preenchida na tela)', () => {
        assert.strictEqual(vazio(limpar({ issueDate: '2026-11-26' })), true);
    });
    test('limpa e limita os dados recebidos', () => {
        const d = limpar({ accessKey: '2626 1100 abc 55', discount: -5, documentType: 'XYZ', items: [{ productId: 'p', quantity: -2, price: 'x', unitType: 'fraction' }] });
        assert.strictEqual(d.accessKey, '26261100' + '55', 'só dígitos');
        assert.strictEqual(d.discount, 0);
        assert.strictEqual(d.documentType, 'Manual');
        assert.deepStrictEqual(d.items[0], { productId: 'p', quantity: 0, price: 0, unitType: 'fraction' });
    });
    test('no máximo 500 itens por rascunho', () => {
        const itens = Array.from({ length: 700 }, (_, i) => ({ productId: String(i), quantity: 1, price: 1 }));
        assert.strictEqual(limpar({ items: itens }).items.length, 500);
    });
    test('total do documento: vazio fica indefinido, zero é aceito', () => {
        assert.strictEqual(limpar({ documentTotal: '' }).documentTotal, undefined);
        assert.strictEqual(limpar({ documentTotal: 0 }).documentTotal, 0);
    });
});
