const { test, describe } = require('node:test');
const assert = require('node:assert');
const { simulateWithdrawal, isFractionable, perPack, totalUnits, packEquivalent, describeStock } = require('../utils/stock');

const papel = { name: 'Papel A4', unit: 'Pacote', fractionUnit: 'Folha', unitsPerPack: 50, quantity: 10, looseQuantity: 0 };
const agua = { name: 'Água', unit: 'Fardo', quantity: 5, fractionUnit: '', unitsPerPack: 1 };

describe('Estoque com retirada fracionada', () => {
    test('retirar 5 folhas abre um pacote', () => {
        assert.deepStrictEqual(simulateWithdrawal(papel, [{ quantity: 5, unitType: 'fraction' }]), { ok: true, quantity: 9, looseQuantity: 45 });
    });

    test('usa primeiro as folhas avulsas', () => {
        const r = simulateWithdrawal({ ...papel, quantity: 9, looseQuantity: 45 }, [{ quantity: 40, unitType: 'fraction' }]);
        assert.deepStrictEqual(r, { ok: true, quantity: 9, looseQuantity: 5 });
    });

    test('pacotes inteiros saem antes das frações no mesmo pedido', () => {
        const r = simulateWithdrawal({ ...papel, looseQuantity: 45 }, [{ quantity: 2, unitType: 'pack' }, { quantity: 60, unitType: 'fraction' }]);
        assert.deepStrictEqual(r, { ok: true, quantity: 7, looseQuantity: 35 });
    });

    test('bloqueia acima do disponível', () => {
        const r = simulateWithdrawal({ ...papel, quantity: 1, looseQuantity: 3 }, [{ quantity: 60, unitType: 'fraction' }]);
        assert.strictEqual(r.ok, false);
        assert.match(r.reason, /disponível 53/);
    });

    test('produto sem fração não aceita retirada parcial', () => {
        const r = simulateWithdrawal(agua, [{ quantity: 1, unitType: 'fraction' }]);
        assert.strictEqual(r.ok, false);
        assert.match(r.reason, /não permite retirada fracionada/);
    });

    test('retirada inteira usa só embalagens fechadas', () => {
        const r = simulateWithdrawal({ ...papel, quantity: 1, looseQuantity: 49 }, [{ quantity: 2, unitType: 'pack' }]);
        assert.strictEqual(r.ok, false);
        assert.match(r.reason, /49 Folha avulsas/);
    });

    test('conversões e textos auxiliares', () => {
        assert.ok(isFractionable(papel) && !isFractionable(agua));
        assert.strictEqual(perPack(papel), 50);
        assert.strictEqual(perPack(agua), 1);
        assert.strictEqual(totalUnits({ ...papel, looseQuantity: 20 }), 520);
        assert.strictEqual(packEquivalent({ quantity: 25, unitType: 'fraction' }, papel), 0.5);
        assert.strictEqual(describeStock({ ...papel, quantity: 9, looseQuantity: 28 }), '9 Pacote + 28 Folha');
    });
});

const { consolidarAvulsas } = require('../utils/stock');
test('devolução de kit inteiro retirado por fração volta como kit fechado', () => {
    const kit = { name: 'KIT 20 CUBO MÁGICO', unit: 'Kit', fractionUnit: 'Cubo', unitsPerPack: 20 };
    assert.deepStrictEqual(consolidarAvulsas({ ...kit, quantity: 0, looseQuantity: 20 }), { quantity: 1, looseQuantity: 0 });
    assert.deepStrictEqual(consolidarAvulsas({ ...kit, quantity: 3, looseQuantity: 47 }), { quantity: 5, looseQuantity: 7 });
    assert.strictEqual(consolidarAvulsas({ ...kit, quantity: 3, looseQuantity: 19 }), null);
    assert.strictEqual(consolidarAvulsas({ name: 'Caneta', unit: 'Cx', quantity: 3, looseQuantity: 99 }), null);
});
