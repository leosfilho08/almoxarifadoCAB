const { test, describe } = require('node:test');
const assert = require('node:assert');
const { can, PERMISSIONS: P, ROLES, permissionsOf } = require('../config/permissions');

describe('Permissões por papel', () => {
    test('Admin pode tudo', () => {
        for (const perm of Object.values(P)) assert.ok(can({ role: 'Admin' }, perm), perm);
    });

    test('Solicitante (Operador) só cria e ajusta os próprios pedidos', () => {
        const u = { role: 'Operador' };
        assert.ok(can(u, P.ORDER_CREATE));
        assert.ok(can(u, P.ORDER_EDIT_ITEMS));
        assert.ok(!can(u, P.ORDER_APPROVE), 'não pode aprovar');
        assert.ok(!can(u, P.ORDER_READ_ALL), 'não vê pedidos de outros');
        assert.ok(!can(u, P.PRODUCT_WRITE));
        assert.ok(!can(u, P.BACKUP_MANAGE));
    });

    test('Segregação de funções: almoxarife entrega mas não aprova', () => {
        const almoxarife = { role: 'Almoxarife' };
        assert.ok(can(almoxarife, P.ENTRY_WRITE));
        assert.ok(can(almoxarife, P.ORDER_RETURN));
        assert.ok(!can(almoxarife, P.ORDER_APPROVE), 'quem entrega não aprova');
        assert.ok(!can(almoxarife, P.USER_MANAGE));
    });

    test('Aprovador aprova mas não mexe no estoque', () => {
        const u = { role: 'Aprovador' };
        assert.ok(can(u, P.ORDER_APPROVE));
        assert.ok(can(u, P.ORDER_READ_ALL));
        assert.ok(!can(u, P.PRODUCT_WRITE));
        assert.ok(!can(u, P.ENTRY_WRITE));
    });

    test('Auditor é só leitura', () => {
        const u = { role: 'Auditor' };
        assert.ok(can(u, P.REPORT_READ));
        assert.ok(!can(u, P.ORDER_CREATE));
        assert.ok(!can(u, P.ORDER_APPROVE));
    });

    test('Papel desconhecido ou ausente não tem permissão alguma', () => {
        assert.deepStrictEqual(permissionsOf({ role: 'Fantasma' }), []);
        assert.deepStrictEqual(permissionsOf(null), []);
        assert.ok(!can(undefined, P.ORDER_CREATE));
    });

    test('Todo papel declarado tem ao menos uma permissão', () => {
        for (const r of ROLES) assert.ok(permissionsOf({ role: r }).length > 0, r);
    });
});

describe('Entrega e recebimento (fluxo sem papel)', () => {
    const { can, PERMISSIONS: P } = require('../config/permissions');
    test('almoxarife registra entrega e recebimento', () => {
        assert.ok(can({ role: 'Almoxarife' }, P.ORDER_DELIVER));
    });
    test('aprovador e solicitante não registram entrega', () => {
        assert.ok(!can({ role: 'Aprovador' }, P.ORDER_DELIVER));
        assert.ok(!can({ role: 'Operador' }, P.ORDER_DELIVER));
        assert.ok(!can({ role: 'Auditor' }, P.ORDER_DELIVER));
    });
});
