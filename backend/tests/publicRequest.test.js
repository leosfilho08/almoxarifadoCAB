const { test, describe } = require('node:test');
const assert = require('node:assert');

// A validação do nome é interna ao controller; testamos pela regra pública documentada.
const { validarNomeSolicitante } = require('../utils/requesterName');

describe('Nome de quem solicita pelo QR (auditoria)', () => {
    test('aceita nome completo e padroniza a grafia', () => {
        assert.deepStrictEqual(validarNomeSolicitante('  maria   da SILVA '), { ok: true, nome: 'Maria da Silva' });
        assert.strictEqual(validarNomeSolicitante('joão pedro souza').nome, 'João Pedro Souza');
    });
    test('recusa nome com uma palavra só', () => {
        assert.match(validarNomeSolicitante('Maria').message, /nome e sobrenome/i);
    });
    test('recusa nomes genéricos', () => {
        for (const n of ['secretaria', 'almoxarifado', 'usuario teste', 'teste teste']) {
            assert.strictEqual(validarNomeSolicitante(n).ok, false, n);
        }
    });
    test('recusa rabiscos', () => {
        assert.strictEqual(validarNomeSolicitante('aaa aaa').ok, false);
        assert.strictEqual(validarNomeSolicitante('xx').ok, false);
    });
});
