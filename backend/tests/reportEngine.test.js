const { test, describe } = require('node:test');
const assert = require('node:assert');
const motor = require('../utils/reportEngine');

const papel = { unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50, quantity: 9, looseQuantity: 25, price: 20 };

describe('Motor único de relatórios', () => {
    test('compra ou saída fracionada vira unidade de estoque (100 folhas = 2 pacotes)', () => {
        assert.strictEqual(motor.emEmbalagens(papel, 100, 'fraction'), 2);
        assert.strictEqual(motor.emEmbalagens(papel, 3, 'pack'), 3);
    });
    test('saldo atual soma embalagens e avulsas', () => {
        assert.strictEqual(motor.saldoAtual(papel), 9.5);
    });
    test('custo médio ponderado considera só entradas até a data', () => {
        const lista = [
            { tipo: 'ENTRADA', date: new Date('2026-07-01'), qty: 10, price: 20 },
            { tipo: 'ENTRADA', date: new Date('2026-08-01'), qty: 10, price: 30 },
            { tipo: 'SAÍDA', date: new Date('2026-08-05'), qty: -5, price: 0 },
            { tipo: 'ENTRADA', date: new Date('2026-12-01'), qty: 100, price: 99 },
        ];
        assert.strictEqual(motor.custoMedio(lista, new Date('2026-09-30'), 0), 25);
        assert.strictEqual(motor.custoMedio([], new Date(), 17), 17, 'sem entradas usa o preço do cadastro');
    });
    test('período mês a mês respeita início e fim parciais', () => {
        const f = motor.faixasDoPeriodo(new Date(2026, 6, 15), new Date(2026, 8, 10, 23, 59), 'month');
        assert.deepStrictEqual(f.map((x) => x.rotulo), ['07/2026', '08/2026', '09/2026']);
        assert.strictEqual(f[0].de.getDate(), 15);
        assert.strictEqual(f[2].ate.getDate(), 10);
    });
    test('período consolidado é uma faixa só', () => {
        assert.strictEqual(motor.faixasDoPeriodo(new Date(2026, 0, 1), new Date(2026, 11, 31), 'period').length, 1);
    });
});
