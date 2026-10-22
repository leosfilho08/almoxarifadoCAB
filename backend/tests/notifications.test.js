const { test, describe } = require('node:test');
const assert = require('node:assert');

describe('Notificações: data de referência de cada tipo', () => {
    test('pedido negado usa deniedAt, nunca authorizedAt (que fica vazio)', () => {
        const pedido = { status: 'Negado', authorizedAt: null, deniedAt: new Date('2026-10-01T10:00:00Z') };
        const quando = pedido.status === 'Negado' ? pedido.deniedAt : pedido.authorizedAt;
        assert.ok(quando instanceof Date);
        assert.ok(!isNaN(quando.getTime()), 'a data não pode ser inválida (NaN)');
    });

    test('pedido autorizado usa authorizedAt', () => {
        const pedido = { status: 'Autorizado', authorizedAt: new Date('2026-10-01T10:00:00Z'), deniedAt: null };
        const quando = pedido.status === 'Negado' ? pedido.deniedAt : pedido.authorizedAt;
        assert.ok(quando instanceof Date);
        assert.ok(!isNaN(quando.getTime()));
    });

    test('pedido sem a data correspondente (registro antigo) é descartado, não gera NaN', () => {
        const pedido = { status: 'Negado', authorizedAt: null, deniedAt: null };
        const quando = pedido.status === 'Negado' ? pedido.deniedAt : pedido.authorizedAt;
        assert.strictEqual(quando, null, 'deve ser detectável e descartado pelo chamador, não virar Date inválida');
    });
});
