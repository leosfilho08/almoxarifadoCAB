const { test, describe } = require('node:test');
const assert = require('node:assert');
const { numeroWhatsapp, emailValido, textoAviso } = require('../utils/orderNotice');

describe('Aviso de pedido autorizado', () => {
    test('número de WhatsApp brasileiro ganha o 55 e perde a formatação', () => {
        assert.strictEqual(numeroWhatsapp('(81) 99876-5432'), '5581998765432');
        assert.strictEqual(numeroWhatsapp('5581998765432'), '5581998765432');
        assert.strictEqual(numeroWhatsapp('ramal 230'), '', 'ramal não é WhatsApp');
    });
    test('reconhece e-mail válido', () => {
        assert.ok(emailValido('maria@americanobatista.com.br'));
        assert.ok(!emailValido('ramal 230'));
    });
    test('mensagem traz número do pedido, setor e itens', () => {
        const t = textoAviso({ _id: 'aaaaaaaaaaaaaaaaaa52935f', sectorId: { name: 'Secretaria' }, items: [{ productId: { name: 'Papel A4' }, quantity: 2 }] });
        assert.match(t, /#52935F/); assert.match(t, /Secretaria/); assert.match(t, /Papel A4: 2/);
    });
});
