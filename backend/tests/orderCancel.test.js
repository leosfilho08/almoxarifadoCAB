const test = require('node:test');
const assert = require('node:assert');
const Order = require('../models/Order');
const reserva = require('../utils/reservation');
const audit = require('../utils/audit');

audit.registrarAuditoria = () => {};
const ctrl = require('../controllers/orderController');
const { situacaoMaterial } = require('../utils/pedidosDoProduto');

const ID = 'a'.repeat(24);
const chamar = async (pedido, user, reason = 'pedido repetido', matched = 1) => {
    const gravacoes = []; const liberados = [];
    const original = { findById: Order.findById, updateOne: Order.updateOne, liberar: reserva.liberar };
    let primeira = true;
    Order.findById = () => {
        if (primeira) { primeira = false; return Promise.resolve(pedido); }
        const q = { populate: () => q, lean: () => Promise.resolve({ ...pedido, status: 'Cancelado' }) };
        return q;
    };
    Order.updateOne = async (filtro, set) => { gravacoes.push({ filtro, set: set.$set }); return { matchedCount: matched }; };
    reserva.liberar = async (o) => { liberados.push(o._id); };
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    try { await ctrl.cancel({ params: { id: ID }, body: { reason }, user }, res, (e) => { throw e; }); } finally { Object.assign(Order, { findById: original.findById, updateOne: original.updateOne }); reserva.liberar = original.liberar; }
    return { res, gravacoes, liberados };
};

const dono = { id: 'u1', role: 'Operador' };
const aprovador = { id: 'u2', role: 'Aprovador' };
const pendente = { _id: ID, status: 'Pendente', createdBy: 'u1' };
const reservado = { _id: ID, status: 'Autorizado', createdBy: 'u1', stockMode: 'reserva' };

test('solicitante cancela o próprio pedido pendente e nada é apagado', async () => {
    const r = await chamar(pendente, dono);
    assert.equal(r.res.code, 200);
    assert.equal(r.gravacoes[0].set.status, 'Cancelado');
    assert.equal(r.gravacoes[0].set.cancelReason, 'pedido repetido');
    assert.equal(r.liberados.length, 0);
    assert.equal(ctrl.remove, undefined);
});

test('solicitante não cancela pedido alheio nem pedido já autorizado', async () => {
    assert.equal((await chamar({ ...pendente, createdBy: 'outro' }, dono)).res.code, 403);
    assert.equal((await chamar(reservado, dono)).res.code, 403);
});

test('cancelar pedido reservado libera a reserva', async () => {
    const r = await chamar(reservado, aprovador);
    assert.equal(r.res.code, 200);
    assert.equal(r.liberados.length, 1);
});

test('material já retirado não se cancela, e motivo é obrigatório', async () => {
    assert.equal((await chamar({ ...reservado, stockReleasedAt: new Date() }, aprovador)).res.code, 400);
    assert.equal((await chamar({ ...reservado, stockMode: 'baixa_na_aprovacao' }, aprovador)).res.code, 400);
    assert.equal((await chamar(pendente, dono, ' ')).res.code, 400);
    assert.equal((await chamar({ ...pendente, status: 'Negado' }, aprovador)).res.code, 400);
});

test('se o pedido mudou no meio do caminho, não libera reserva', async () => {
    const r = await chamar(reservado, aprovador, 'desistência', 0);
    assert.equal(r.res.code, 409);
    assert.equal(r.liberados.length, 0);
    assert.equal(situacaoMaterial({ status: 'Cancelado' }), 'Cancelado');
});
