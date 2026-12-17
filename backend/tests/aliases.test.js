const { test, describe } = require('node:test');
const assert = require('node:assert');
const { DICIONARIO, limparApelidos, sugerir, chave } = require('../utils/aliases');

const ctxVazio = { grupos: [], comApelido: [] };
const nomes = (r) => r.map((x) => x.alias);

describe('Apelidos: limpeza da lista digitada', () => {
    test('tira vazios, repetidos (sem acento/maiúscula) e o que é igual ao nome', () => {
        assert.deepStrictEqual(limparApelidos([' Pano de chão ', 'pano de chao', '', 'PANO DE CHÃO', 'Saco alvejado'], 'Saco alvejado'), ['Pano de chão']);
    });
    test('limita tamanho (40) e quantidade (12)', () => {
        assert.strictEqual(limparApelidos(['a'.repeat(100)])[0].length, 40);
        assert.strictEqual(limparApelidos(Array.from({ length: 30 }, (_, i) => `apelido ${i}`)).length, 12);
    });
    test('aceita entrada que não é lista', () => assert.deepStrictEqual(limparApelidos(undefined), []));
});

describe('Apelidos: sugestões do dicionário', () => {
    test('o exemplo do administrador: saco alvejado → pano de chão', () => {
        assert.ok(nomes(sugerir('Saco Alvejado 50x70 Branco', ctxVazio)).includes('pano de chão'));
    });
    test('funciona no sentido contrário e no plural', () => {
        assert.ok(nomes(sugerir('PANOS DE CHAO', ctxVazio)).includes('saco alvejado'));
    });
    test('não sugere o que o nome já diz', () => {
        const r = nomes(sugerir('Papel sulfite A4 75g', ctxVazio));
        assert.ok(!r.includes('sulfite') && !r.includes('papel sulfite'));
        assert.ok(r.includes('papel a4') || r.includes('resma'));
    });
    test('não repete o que já foi escolhido', () => {
        assert.ok(!nomes(sugerir('Saco alvejado', ctxVazio, ['Pano de chão'])).includes('pano de chão'));
    });
    test('item sem sinônimo conhecido não recebe sugestão', () => assert.deepStrictEqual(sugerir('Caneta esferográfica azul', ctxVazio), []));
    test('cada grupo do dicionário tem pelo menos 2 termos e nenhum termo está em dois grupos', () => {
        const vistos = new Map();
        for (const g of DICIONARIO) {
            assert.ok(g.length >= 2);
            for (const t of g) { assert.ok(!vistos.has(chave(t)), `termo repetido no dicionário: ${t}`); vistos.set(chave(t), true); }
        }
    });
});

describe('Apelidos: o que o sistema aprendeu', () => {
    test('grupo aprendido é sugerido para um nome que o contenha', () => {
        const ctx = { grupos: [{ terms: ['vassoura de nylon', 'vassourão', 'vassoura de salão'] }], comApelido: [] };
        const r = sugerir('Vassoura de nylon 40cm', ctx);
        assert.deepStrictEqual(r.filter((x) => x.origem === 'aprendido').map((x) => x.alias).sort(), ['vassoura de salão', 'vassourão']);
    });
    test('produto parecido que já tem apelido empresta os apelidos', () => {
        const { preparar } = require('../utils/similar');
        const ctx = { grupos: [], comApelido: [{ nome: 'Fita adesiva larga transparente 48x50', apelidos: ['fita de embalagem'], prep: preparar('Fita adesiva larga transparente 48x50') }] };
        const r = sugerir('Fita adesiva larga transparente 45x50', ctx);
        assert.ok(r.some((x) => x.alias === 'fita de embalagem' && x.origem === 'produto parecido'));
    });
    test('produto de nome diferente não empresta apelido', () => {
        const { preparar } = require('../utils/similar');
        const ctx = { grupos: [], comApelido: [{ nome: 'Tesoura escolar', apelidos: ['cortador'], prep: preparar('Tesoura escolar') }] };
        assert.deepStrictEqual(sugerir('Papel A3', ctx).filter((x) => x.origem === 'produto parecido'), []);
    });
});

describe('Apelidos: mesmo item em outra medida', () => {
    test('grupo aprendido reconhece o produto pelo nome, mesmo com outra medida', () => {
        const ctx = { grupos: [{ terms: ['puxa-água', 'rodinho'], names: ['Rodo de espuma 40cm'] }], comApelido: [] };
        const r = sugerir('Rodo de espuma 60cm', ctx);
        assert.ok(r.some((x) => x.alias === 'rodinho' && x.origem === 'aprendido'));
        assert.strictEqual(r.filter((x) => chave(x.alias) === 'puxa agua').length, 1, 'apelido igual (com ou sem hífen) aparece uma vez só');
    });
    test('não confunde itens só porque uma palavra é igual', () => {
        const ctx = { grupos: [{ terms: ['rodinho'], names: ['Rodo de espuma 40cm'] }], comApelido: [] };
        assert.deepStrictEqual(sugerir('Rodo de cozinha', ctx).filter((x) => x.origem === 'aprendido'), []);
    });
    test('o nome do produto nunca é sugerido como apelido', () => {
        const ctx = { grupos: [{ terms: ['rodinho'], names: ['Rodo de espuma 40cm'] }], comApelido: [] };
        assert.ok(!nomes(sugerir('Rodinho para piso', ctx)).includes('rodo de espuma 40cm'));
    });
});
