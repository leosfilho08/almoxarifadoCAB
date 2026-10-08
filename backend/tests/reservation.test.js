const { test, describe } = require('node:test');
const assert = require('node:assert');
const { disponivel, unidadesDosItens } = require('../utils/reservation');

const papel = { name: 'Papel A4', unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50, quantity: 10, looseQuantity: 0, reservedUnits: 0 };

describe('Reserva de estoque', () => {
    test('disponível = físico − reservado', () => {
        assert.strictEqual(disponivel(papel), 500);
        assert.strictEqual(disponivel({ ...papel, reservedUnits: 120 }), 380);
    });
    test('nunca fica negativo', () => {
        assert.strictEqual(disponivel({ ...papel, reservedUnits: 9999 }), 0);
    });
    test('avulsas contam no disponível', () => {
        assert.strictEqual(disponivel({ ...papel, quantity: 2, looseQuantity: 30, reservedUnits: 50 }), 80);
    });
    test('unidades de um pedido misto (2 pacotes + 15 folhas = 115 folhas)', () => {
        assert.strictEqual(unidadesDosItens(papel, [{ quantity: 2, unitType: 'pack' }, { quantity: 15, unitType: 'fraction' }]), 115);
    });
    test('produto sem fração: a unidade básica é a própria unidade', () => {
        const agua = { unit: 'Fardo', quantity: 5, unitsPerPack: 1, fractionUnit: '', reservedUnits: 2 };
        assert.strictEqual(disponivel(agua), 3);
        assert.strictEqual(unidadesDosItens(agua, [{ quantity: 2 }]), 2);
    });
});
