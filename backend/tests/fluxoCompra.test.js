const test = require('node:test');
const assert = require('node:assert');
const { podeIr, negarMudanca, proximoNumeroDe, situacaoPrazo, notificacoesCompra, STATUS } = require('../utils/fluxoCompra');

const almoxarife = { id: 'u-alm', role: 'Almoxarife' };
const aprovador = { id: 'u-apr', role: 'Aprovador' };
const admin = { id: 'u-adm', role: 'Admin' };
const solicitante = { id: 'u-sol', role: 'Operador' };

test('fluxo do diagrama: autorizar → comprar → chegou → retirada, e quem desiste/recusa', () => {
    assert.deepStrictEqual(STATUS, ['Pendente', 'Aprovada', 'Comprada', 'Chegou', 'Retirada', 'Recusada', 'Cancelada']);
    for (const [de, para] of [['Pendente', 'Aprovada'], ['Aprovada', 'Comprada'], ['Comprada', 'Chegou'], ['Chegou', 'Retirada'], ['Aprovada', 'Chegou'], ['Pendente', 'Recusada']]) assert.ok(podeIr(de, para), `${de} → ${para}`);
    for (const [de, para] of [['Pendente', 'Comprada'], ['Comprada', 'Retirada'], ['Retirada', 'Chegou'], ['Comprada', 'Cancelada'], ['Cancelada', 'Pendente']]) assert.ok(!podeIr(de, para), `${de} → ${para}`);
});

test('só quem autoriza autoriza (almoxarife NÃO autoriza); só o almoxarifado registra compra e chegada', () => {
    assert.strictEqual(negarMudanca(aprovador, { status: 'Pendente' }, 'Aprovada'), null);
    assert.strictEqual(negarMudanca(admin, { status: 'Pendente' }, 'Recusada'), null);
    assert.match(negarMudanca(almoxarife, { status: 'Pendente' }, 'Aprovada'), /autoriza/);
    assert.match(negarMudanca(solicitante, { status: 'Pendente' }, 'Aprovada'), /autoriza/);
    assert.strictEqual(negarMudanca(almoxarife, { status: 'Aprovada' }, 'Comprada'), null);
    assert.strictEqual(negarMudanca(almoxarife, { status: 'Comprada' }, 'Chegou'), null);
    assert.match(negarMudanca(aprovador, { status: 'Aprovada' }, 'Comprada'), /almoxarifado/);
    assert.match(negarMudanca(solicitante, { status: 'Comprada' }, 'Chegou'), /almoxarifado/);
});

test('quem pediu cancela só enquanto aguarda autorização e pode confirmar a própria retirada', () => {
    assert.strictEqual(negarMudanca(solicitante, { status: 'Pendente' }, 'Cancelada', { dono: true }), null);
    assert.match(negarMudanca(solicitante, { status: 'Aprovada' }, 'Cancelada', { dono: true }), /enquanto/);
    assert.match(negarMudanca(solicitante, { status: 'Pendente' }, 'Cancelada', { dono: false }), /enquanto/);
    assert.strictEqual(negarMudanca(solicitante, { status: 'Chegou' }, 'Retirada', { dono: true }), null);
    assert.match(negarMudanca(solicitante, { status: 'Chegou' }, 'Retirada', { dono: false }), /almoxarifado ou quem pediu/);
});

test('código sequencial por ano a partir do maior já usado (nunca repete)', () => {
    assert.strictEqual(proximoNumeroDe(null, 2026), 'SC-2026-0001');
    assert.strictEqual(proximoNumeroDe('SC-2026-0009', 2026), 'SC-2026-0010');
    assert.strictEqual(proximoNumeroDe('SC-2026-0099', 2026), 'SC-2026-0100');
    assert.strictEqual(proximoNumeroDe('SC-2025-0310', 2026), 'SC-2026-0001');
});

test('prazo da compra online: faltam dias ou está atrasada; só vale para "Comprada"', () => {
    const hoje = new Date('2026-12-18T15:00:00Z');
    assert.deepStrictEqual(situacaoPrazo({ status: 'Comprada', expectedArrival: new Date('2026-12-22T12:00:00Z') }, hoje), { dias: 4, atrasada: false });
    assert.deepStrictEqual(situacaoPrazo({ status: 'Comprada', expectedArrival: new Date('2026-12-16T12:00:00Z') }, hoje), { dias: -2, atrasada: true });
    assert.strictEqual(situacaoPrazo({ status: 'Chegou', expectedArrival: new Date('2026-12-16T12:00:00Z') }, hoje), null);
    assert.strictEqual(situacaoPrazo({ status: 'Comprada' }, hoje), null);
});

test('avisos: nova solicitação para quem autoriza, autorizada para quem compra, andamento para quem pediu', () => {
    const base = { name: 'Papel A4', quantity: 10, unit: 'resma', requestedBy: { _id: 'u-sol', name: 'Maria' }, sectorId: { name: 'Secretaria' }, createdAt: new Date('2026-12-18T10:00:00Z') };
    const pend = { ...base, _id: 'a1', number: 'SC-2026-0001', status: 'Pendente' };
    const aut = { ...base, _id: 'a2', number: 'SC-2026-0002', status: 'Aprovada', decidedAt: new Date('2026-12-18T11:00:00Z') };
    const chegou = { ...base, _id: 'a3', number: 'SC-2026-0003', status: 'Chegou', updatedAt: new Date('2026-12-18T12:00:00Z') };

    const paraAprovador = notificacoesCompra(aprovador, [pend, aut, chegou]);
    assert.deepStrictEqual(paraAprovador.map((n) => n.id), ['sc:a1:Pendente']);
    assert.ok(paraAprovador[0].alerta && /Nova solicitação de compra SC-2026-0001/.test(paraAprovador[0].titulo) && /Maria · Secretaria/.test(paraAprovador[0].mensagem));

    assert.deepStrictEqual(notificacoesCompra(almoxarife, [pend, aut, chegou]).map((n) => n.id), ['sc:a2:Aprovada:c']);

    const paraSolicitante = notificacoesCompra(solicitante, [pend, aut, chegou]);
    assert.deepStrictEqual(paraSolicitante.map((n) => n.id).sort(), ['sc:a2:Aprovada', 'sc:a3:Chegou']);
    assert.ok(paraSolicitante.find((n) => n.id === 'sc:a3:Chegou').alerta, 'chegada do material abre balão');
});

test('aviso de compra atrasada vai para o almoxarife e para quem pediu; recusa mostra o motivo', () => {
    const d = { _id: 'b1', number: 'SC-2026-0004', name: 'Cabo HDMI', quantity: 2, unit: 'un', status: 'Comprada', requestedBy: { _id: 'u-sol' }, expectedArrival: new Date('2026-12-10T12:00:00Z'), updatedAt: new Date() };
    const hoje = new Date('2026-12-18T12:00:00Z');
    assert.strictEqual(notificacoesCompra(almoxarife, [d], hoje).filter((n) => n.titulo.startsWith('Compra atrasada')).length, 1);
    assert.strictEqual(notificacoesCompra(solicitante, [d], hoje).filter((n) => n.titulo.startsWith('Compra atrasada')).length, 1);
    assert.strictEqual(notificacoesCompra(aprovador, [d], hoje).length, 0);
    const r = notificacoesCompra(solicitante, [{ ...d, status: 'Recusada', decisionNote: 'Sem verba' }], hoje);
    assert.match(r[0].mensagem, /Motivo: Sem verba/);
});
