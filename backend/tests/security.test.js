const { test, describe } = require('node:test');
const assert = require('node:assert');
const seg = require('../utils/security');
const { diferencas } = require('../utils/audit');

describe('Política de senha', () => {
    test('recusa senhas padrão e fracas', () => {
        for (const s of ['admin', '123', 'mudar123', '12345678', 'senha']) assert.ok(seg.ehSenhaFraca(s, 'x'), s);
    });
    test('exige 8 caracteres, letras e números', () => {
        assert.match(seg.validarSenha('abc12'), /8 caracteres/);
        assert.match(seg.validarSenha('somenteletras'), /letras e números/);
        assert.strictEqual(seg.validarSenha('Almox2026cab'), null);
    });
    test('não pode conter o nome de usuário', () => {
        assert.match(seg.validarSenha('maria2026x', 'maria'), /nome de usuário/);
    });
});

describe('Bloqueio por tentativas de login', () => {
    test('bloqueia após 5 falhas e libera com sucesso', () => {
        const u = `teste-${Date.now()}`; const ip = '10.0.0.9';
        assert.strictEqual(seg.segundosBloqueado(u, ip), 0);
        for (let i = 0; i < seg.MAX_TENTATIVAS; i++) seg.registrarFalha(u, ip);
        assert.ok(seg.segundosBloqueado(u, ip) > 0, 'deve estar bloqueado');
        seg.limparFalhas(u, ip);
        assert.strictEqual(seg.segundosBloqueado(u, ip), 0);
    });
    test('o bloqueio é por usuário e endereço (não afeta outros)', () => {
        const u = `outro-${Date.now()}`;
        for (let i = 0; i < seg.MAX_TENTATIVAS; i++) seg.registrarFalha(u, '10.0.0.1');
        assert.strictEqual(seg.segundosBloqueado(u, '10.0.0.2'), 0);
    });
});

describe('Auditoria', () => {
    test('registra só o que mudou', () => {
        const d = diferencas({ name: 'Papel', price: 10, quantity: 5, updatedAt: 1 }, { name: 'Papel', price: 12, quantity: 5, updatedAt: 2 });
        assert.deepStrictEqual(d, { price: { de: 10, para: 12 } });
    });
    test('sem mudança, nada é registrado', () => {
        assert.strictEqual(diferencas({ name: 'A' }, { name: 'A' }), undefined);
    });
    test('nunca registra senha', () => {
        assert.strictEqual(diferencas({ password: 'a' }, { password: 'b' }), undefined);
    });
});
