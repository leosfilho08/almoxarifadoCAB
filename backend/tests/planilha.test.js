const { test, describe } = require('node:test');
const assert = require('node:assert');
const { sectorFromLocal } = require('../utils/planilhaImport');

describe('Planilha patrimonial', () => {
    test('setor vem do local sem o complemento entre parênteses', () => {
        assert.strictEqual(sectorFromLocal('Coordenação (1° andar)'), 'Coordenação');
        assert.strictEqual(sectorFromLocal('Financeiro'), 'Financeiro');
        assert.strictEqual(sectorFromLocal('Sala 12'), 'Sala 12');
        assert.strictEqual(sectorFromLocal('Guarita - área externa'), 'Guarita - área externa');
    });
});
