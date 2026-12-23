const test = require('node:test');
const assert = require('node:assert');
const { criarNumerado } = require('../utils/numeracao');

test('o número continua do maior já usado, mesmo com buracos por exclusão', async () => {
    const ano = new Date().getFullYear();
    const usados = [`PC-${ano}-0001`, `PC-${ano}-0003`];   // o 0002 foi apagado
    const Model = {
        findOne: () => ({ sort: () => ({ select: () => ({ lean: async () => ({ number: [...usados].sort().at(-1) }) }) }) }),
        create: async (d) => { if (usados.includes(d.number)) throw Object.assign(new Error('dup'), { code: 11000 }); usados.push(d.number); return d; },
    };
    const po = await criarNumerado(Model, 'PC', {});
    assert.equal(po.number, `PC-${ano}-0004`);
});
