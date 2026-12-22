const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');

const Order = require('../models/Order');
const reserva = require('../utils/reservation');
const ctrl = require('../controllers/orderController');
const { updateOrderStatusSchema } = require('../validators/orderValidator');

const res = () => {
    const r = { code: 200, body: null };
    r.status = (c) => { r.code = c; return r; };
    r.json = (b) => { r.body = b; return r; };
    return r;
};
const req = (status, extra = {}) => ({ params: { id: '64b000000000000000000001' }, body: { status, ...extra }, user: { id: 'u1', role: 'Admin', permissions: [] } });

describe('Autorizar/negar pedido: corrida e motivo', () => {
    const orig = {};
    let chamadas;
    beforeEach(() => {
        chamadas = { liberar: 0, reservar: 0, updateFiltro: null, updateSet: null };
        orig.findById = Order.findById; orig.updateOne = Order.updateOne;
        orig.reservar = reserva.reservar; orig.liberar = reserva.liberar;
        const pedido = { _id: '64b000000000000000000001', status: 'Pendente', items: [] };
        Order.findById = () => {
            const q = Promise.resolve(pedido);
            q.populate = () => q; q.lean = () => Promise.resolve({ ...pedido, status: 'Autorizado' }); q.select = () => q;
            return q;
        };
        reserva.reservar = async () => { chamadas.reservar++; };
        reserva.liberar = async () => { chamadas.liberar++; };
    });
    afterEach(() => { Order.findById = orig.findById; Order.updateOne = orig.updateOne; reserva.reservar = orig.reservar; reserva.liberar = orig.liberar; });

    test('a gravação só vale se o pedido ainda está Pendente', async () => {
        Order.updateOne = async (filtro, upd) => { chamadas.updateFiltro = filtro; chamadas.updateSet = upd.$set; return { matchedCount: 1 }; };
        const r = res();
        await ctrl.updateStatus(req('Autorizado'), r, (e) => { throw e; });
        assert.strictEqual(chamadas.updateFiltro.status, 'Pendente');
        assert.strictEqual(chamadas.updateSet.status, 'Autorizado');
        assert.strictEqual(chamadas.liberar, 0);
    });

    test('segunda autorização simultânea: 409 e a reserva é devolvida', async () => {
        Order.updateOne = async () => ({ matchedCount: 0 });
        const r = res();
        await ctrl.updateStatus(req('Autorizado'), r, (e) => { throw e; });
        assert.strictEqual(r.code, 409);
        assert.match(r.body.message, /outra pessoa/);
        assert.strictEqual(chamadas.reservar, 1);
        assert.strictEqual(chamadas.liberar, 1, 'sem devolver, o material ficaria separado duas vezes');
    });

    test('negar grava o motivo (limitado a 300 caracteres)', async () => {
        Order.updateOne = async (f, upd) => { chamadas.updateSet = upd.$set; return { matchedCount: 1 }; };
        await ctrl.updateStatus(req('Negado', { reason: '  Item em falta  ' }), res(), (e) => { throw e; });
        assert.strictEqual(chamadas.updateSet.denialReason, 'Item em falta');
        await ctrl.updateStatus(req('Negado', { reason: 'x'.repeat(500) }), res(), (e) => { throw e; });
        assert.strictEqual(chamadas.updateSet.denialReason.length, 300);
        assert.strictEqual(chamadas.reservar, 0, 'negar nunca mexe no estoque');
    });

    test('negar sem motivo continua válido', async () => {
        Order.updateOne = async (f, upd) => { chamadas.updateSet = upd.$set; return { matchedCount: 1 }; };
        await ctrl.updateStatus(req('Negado'), res(), (e) => { throw e; });
        assert.strictEqual('denialReason' in chamadas.updateSet, false);
    });

    test('validador aceita o motivo e recusa texto gigante', () => {
        assert.strictEqual(updateOrderStatusSchema.validate({ status: 'Negado', reason: 'Sem verba' }).error, undefined);
        assert.ok(updateOrderStatusSchema.validate({ status: 'Negado', reason: 'x'.repeat(301) }).error);
    });
});
