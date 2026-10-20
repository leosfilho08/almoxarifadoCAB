const { test, describe } = require('node:test');
const assert = require('node:assert');
const { depreciar, taxaPadrao } = require('../utils/patrimonyAnalysis');
const { montarEmail } = require('../utils/monthlyEmail');

describe('Depreciação (linear)', () => {
    test('3 anos a 20% ao ano = 60%', () => {
        const r = depreciar(4000, new Date(2023, 9, 1), 20, 0, new Date(2026, 9, 1));
        assert.strictEqual(r.percentual, 60); assert.strictEqual(r.liquido, 1600);
    });
    test('nunca passa do valor depreciável e respeita o residual', () => {
        const r = depreciar(1000, new Date(2000, 0, 1), 10, 10, new Date(2026, 0, 1));
        assert.strictEqual(r.acumulada, 900); assert.strictEqual(r.liquido, 100); assert.ok(r.totalmenteDepreciado);
    });
    test('bem sem valor ou sem data não deprecia', () => {
        assert.strictEqual(depreciar(0, new Date(), 20).acumulada, 0);
        assert.strictEqual(depreciar(500, null, 20).liquido, 500);
    });
    test('taxas usuais por classificação (sem acento e sem maiúsculas)', () => {
        assert.strictEqual(taxaPadrao('Equipamentos de informática'), 20);
        assert.strictEqual(taxaPadrao('Móveis e utensílios'), 10);
        assert.strictEqual(taxaPadrao('Edificações'), 4);
        assert.strictEqual(taxaPadrao('Outra coisa'), 10);
    });
});

describe('E-mail mensal', () => {
    test('monta assunto, corpo e planilha com setores e orçamento', () => {
        const dados = {
            referencia: '09/2026', meses: ['08/2026', '09/2026'],
            resumo: { gastoMes: 330, variacaoMesAnterior: 64.2, variacaoAnoPassado: 60.2, pedidosMes: 6, perdasPeriodo: 0 },
            porSetor: [{ setor: 'Coordenação <b>', gastoMesAtual: 125, orcamento: 150, usoOrcamento: 83.3, alerta: 'atencao', valores: [89, 125], total: 214 }],
            processo: { horasAprovacaoMediana: 5, horasRetiradaMediana: 24, percentualNegados: 1.3, reservasParadas7Dias: 1 },
        };
        const e = montarEmail(dados);
        assert.match(e.assunto, /09\/2026/);
        assert.ok(e.html.includes('Coordenação &lt;b&gt;'), 'nomes são escapados (sem HTML injetado)');
        assert.ok(e.anexo.content.includes('Coordenação <b>;89;125;214;150'));
    });
});
