const { test, describe } = require('node:test');
const assert = require('node:assert');

const { planMissingNumbers } = require('../utils/orderNumber');

describe('Número sequencial dos pedidos', () => {
    test('numera pela ordem de criação, começando em 1', () => {
        const plan = planMissingNumbers([
            { _id: 'c', createdAt: '2026-03-03' },
            { _id: 'a', createdAt: '2026-01-01' },
            { _id: 'b', createdAt: '2026-02-02' },
        ]);
        assert.deepStrictEqual(plan, [{ _id: 'a', number: 1 }, { _id: 'b', number: 2 }, { _id: 'c', number: 3 }]);
    });
    test('continua depois do maior número já usado (pedidos restaurados de backup)', () => {
        const plan = planMissingNumbers([{ _id: 'x', createdAt: '2026-01-01' }], 41);
        assert.deepStrictEqual(plan, [{ _id: 'x', number: 42 }]);
    });
    test('sem pedidos pendentes de número, nada a fazer', () => {
        assert.deepStrictEqual(planMissingNumbers([], 10), []);
    });
});
