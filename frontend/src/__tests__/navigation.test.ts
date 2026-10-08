import { describe, it, expect } from 'vitest';
import { pathToView, viewToPath, ROUTES } from '../lib/router';
import { hasPermission, PERMISSIONS, ROLE_INFO } from '../lib/permissions';

describe('Endereços das telas', () => {
    it('cada tela tem um endereço e volta para a mesma tela', () => {
        for (const view of Object.keys(ROUTES)) expect(pathToView(viewToPath(view))).toBe(view);
    });
    it('aceita barra no final e endereço desconhecido cai no início', () => {
        expect(pathToView('/pedidos/')).toBe('orders');
        expect(pathToView('/')).toBe('home');
        expect(pathToView('/nao-existe')).toBe('');
    });
});

describe('Permissões na interface', () => {
    it('só libera o que veio do servidor', () => {
        const user = { permissions: [PERMISSIONS.ORDER_CREATE] };
        expect(hasPermission(user, PERMISSIONS.ORDER_CREATE)).toBe(true);
        expect(hasPermission(user, PERMISSIONS.ORDER_APPROVE)).toBe(false);
        expect(hasPermission(null, PERMISSIONS.ORDER_CREATE)).toBe(false);
    });
    it('todos os perfis têm nome e descrição em português', () => {
        for (const p of ['Admin', 'Operador', 'Almoxarife', 'Aprovador', 'Auditor']) {
            expect(ROLE_INFO[p].label.length).toBeGreaterThan(3);
            expect(ROLE_INFO[p].description.length).toBeGreaterThan(10);
        }
    });
});
