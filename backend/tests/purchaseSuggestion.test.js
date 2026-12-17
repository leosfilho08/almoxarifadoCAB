const { test, describe } = require('node:test');
const assert = require('node:assert');

/** Mesma conta do utils/purchaseSuggestion: quanto comprar para alcançar o estoque ideal. */
const quantoComprar = ({ disponivel, minimo, idealProprio, consumoDiario = 0, diasCobertura = 30 }) => {
    const ideal = idealProprio != null ? idealProprio : Math.max(minimo, consumoDiario * diasCobertura);
    const paraOIdeal = ideal - disponivel;
    const paraVoltarAoMinimo = minimo - disponivel + (minimo > 0 ? 1 : 0);
    return { ideal, sugerido: Math.max(0, Math.ceil(Math.max(paraOIdeal, paraVoltarAoMinimo))) };
};

describe('Lista de compras: estoque mínimo e ideal', () => {
    test('com estoque ideal definido, compra o que falta para chegar nele', () => {
        const r = quantoComprar({ disponivel: 12, minimo: 15, idealProprio: 40 });
        assert.strictEqual(r.ideal, 40);
        assert.strictEqual(r.sugerido, 28);
    });

    test('sem estoque ideal, calcula pelo consumo dos dias de cobertura', () => {
        const r = quantoComprar({ disponivel: 4, minimo: 20, idealProprio: null, consumoDiario: 2, diasCobertura: 30 });
        assert.strictEqual(r.ideal, 60, '2/dia × 30 dias');
        assert.strictEqual(r.sugerido, 56);
    });

    test('sem consumo e sem ideal, ao menos volta a passar do mínimo', () => {
        const r = quantoComprar({ disponivel: 4, minimo: 20, idealProprio: null, consumoDiario: 0 });
        assert.strictEqual(r.sugerido, 17, 'fica em 21, um acima do mínimo');
    });

    test('ideal menor que o mínimo não deixa o estoque abaixo do mínimo', () => {
        const r = quantoComprar({ disponivel: 2, minimo: 10, idealProprio: 5 });
        assert.strictEqual(r.sugerido, 9, 'prevalece voltar para acima do mínimo');
    });

    test('estoque acima do ideal não sugere compra', () => {
        assert.strictEqual(quantoComprar({ disponivel: 50, minimo: 10, idealProprio: 40 }).sugerido, 0);
    });
});

describe('Lista de compras: agrupamento por fornecedor', () => {
    /** Mesma lógica do utils: o item entra em cada fornecedor que já o vendeu. */
    const agrupar = (linhas) => {
        const mapa = new Map();
        for (const l of linhas) for (const f of l.fornecedores) {
            if (!mapa.has(f.supplierId)) mapa.set(f.supplierId, { nome: f.nome, itens: [], valor: 0 });
            const g = mapa.get(f.supplierId);
            g.itens.push(l.productId);
            g.valor = Math.round((g.valor + l.sugerido * f.ultimoPreco) * 100) / 100;
        }
        return [...mapa.values()];
    };

    test('item vendido por dois fornecedores aparece nos dois, com o preço de cada um', () => {
        const g = agrupar([{ productId: 'p1', sugerido: 10, fornecedores: [
            { supplierId: 'f1', nome: 'Alfa', ultimoPreco: 22.5 },
            { supplierId: 'f2', nome: 'Central', ultimoPreco: 24.9 },
        ] }]);
        assert.strictEqual(g.length, 2);
        assert.strictEqual(g[0].valor, 225);
        assert.strictEqual(g[1].valor, 249);
    });

    test('fornecedor com vários itens soma o total dele', () => {
        const g = agrupar([
            { productId: 'p1', sugerido: 2, fornecedores: [{ supplierId: 'f1', nome: 'Alfa', ultimoPreco: 10 }] },
            { productId: 'p2', sugerido: 3, fornecedores: [{ supplierId: 'f1', nome: 'Alfa', ultimoPreco: 5 }] },
        ]);
        assert.strictEqual(g[0].itens.length, 2);
        assert.strictEqual(g[0].valor, 35);
    });

    test('item nunca comprado não entra em nenhum fornecedor', () => {
        assert.strictEqual(agrupar([{ productId: 'p3', sugerido: 5, fornecedores: [] }]).length, 0);
    });
});

describe('Lista de compras: quem entra na lista (sem ruído)', () => {
    const { classificarReposicao } = require('../utils/purchaseSuggestion');

    test('mínimo próprio manda, mesmo sem consumo', () => {
        const r = classificarReposicao({ disponivel: 3, reorderPoint: 5 });
        assert.deepStrictEqual([r.precisa, r.motivo, r.minimo], [true, 'proprio', 5]);
        assert.strictEqual(classificarReposicao({ disponivel: 6, reorderPoint: 5 }).precisa, false);
    });
    test('sem mínimo e sem consumo, não entra (o antigo "mínimo geral 20" lotava a lista)', () => {
        const r = classificarReposicao({ disponivel: 4, consumoDiario: 0 });
        assert.deepStrictEqual([r.precisa, r.motivo], [false, 'sem_movimento']);
    });
    test('sem mínimo, mas com consumo: mínimo automático = consumo diário × prazo', () => {
        const r = classificarReposicao({ disponivel: 20, consumoDiario: 2, prazoDias: 15 });
        assert.deepStrictEqual([r.minimo, r.precisa, r.motivo], [30, true, 'consumo']);
        assert.strictEqual(classificarReposicao({ disponivel: 31, consumoDiario: 2, prazoDias: 15 }).precisa, false);
    });
    test('item de pouco consumo com bastante estoque não é sugerido', () => {
        assert.strictEqual(classificarReposicao({ disponivel: 5, consumoDiario: 0.01, prazoDias: 15 }).precisa, false);
    });
    test('limite geral só vale quando alguém liga', () => {
        const r = classificarReposicao({ disponivel: 4, consumoDiario: 0, limiteGeral: 10 });
        assert.deepStrictEqual([r.precisa, r.motivo, r.minimo], [true, 'geral', 10]);
    });
    test('prazo maior pede reposição mais cedo', () => {
        assert.strictEqual(classificarReposicao({ disponivel: 40, consumoDiario: 2, prazoDias: 15 }).precisa, false);
        assert.strictEqual(classificarReposicao({ disponivel: 40, consumoDiario: 2, prazoDias: 30 }).precisa, true);
    });
});
