const { test, describe } = require('node:test');
const assert = require('node:assert');
const { perPack, isFractionable } = require('../utils/stock');

/** Mesma conta usada no lançamento e nos relatórios: item em unidade menor → unidade de estoque. */
const packQty = (item, produto) => (item.unitType === 'fraction' && isFractionable(produto) ? item.quantity / perPack(produto) : item.quantity);
const valor = (item, produto) => Math.round(packQty(item, produto) * item.price * 100) / 100;

const estopa = { unit: 'Quilo', fractionUnit: 'Grama', unitsPerPack: 1000, quantity: 0, looseQuantity: 0 };
const agua = { unit: 'Fardo', quantity: 0, unitsPerPack: 1, fractionUnit: '' };

describe('Compra em unidade fracionada', () => {
    test('339 g de estopa a R$ 29,50/kg custam R$ 10,00', () => {
        assert.strictEqual(valor({ quantity: 339, unitType: 'fraction', price: 29.5 }, estopa), 10.00);
    });
    test('2,5 kg comprados como 2500 g equivalem a 2,5 unidades de estoque', () => {
        assert.strictEqual(packQty({ quantity: 2500, unitType: 'fraction' }, estopa), 2.5);
        assert.strictEqual(valor({ quantity: 2500, unitType: 'fraction', price: 29.5 }, estopa), 73.75);
    });
    test('compra na unidade de estoque não muda nada', () => {
        assert.strictEqual(packQty({ quantity: 3, unitType: 'pack' }, estopa), 3);
        assert.strictEqual(valor({ quantity: 3, unitType: 'pack', price: 29.5 }, estopa), 88.5);
    });
    test('produto sem fração ignora a unidade menor', () => {
        assert.strictEqual(packQty({ quantity: 4, unitType: 'fraction' }, agua), 4);
    });
    test('o estoque guarda embalagens fechadas e o resto como avulsas', () => {
        const total = 0 * perPack(estopa) + 0 + 1339;      // saldo zero + compra de 1339 g
        const embalagens = Math.floor(total / perPack(estopa));
        assert.strictEqual(embalagens, 1);
        assert.strictEqual(total - embalagens * perPack(estopa), 339);
    });
});
