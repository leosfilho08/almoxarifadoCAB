import { describe, expect, it } from 'vitest';
import { filtrarSecoes } from '../components/MobileNav';

const secoes = [
    { name: 'Operação', links: [{ name: 'Início', view: 'home' }, { name: 'Pedidos', view: 'orders' }] },
    { name: 'Administração', links: [{ name: 'Usuários', view: 'users' }] },
];

describe('busca do menu no celular', () => {
    it('ignora acento e maiúscula e esconde seções sem resultado', () => {
        expect(filtrarSecoes(secoes, ' USUARIOS ')).toEqual([{ name: 'Administração', links: [{ name: 'Usuários', view: 'users' }] }]);
    });
    it('sem texto mostra tudo', () => {
        expect(filtrarSecoes(secoes, '')).toBe(secoes);
    });
});
