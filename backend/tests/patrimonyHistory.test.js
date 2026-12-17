const { test, describe } = require('node:test');
const assert = require('node:assert');
const { eventosDeMudanca } = require('../utils/patrimonyHistory');
const { contagens, extrairTombamento } = require('../utils/inventoryCounts');

const bem = (o = {}) => ({ _id: '1', tagNumber: '100', name: 'Notebook', description: 'Notebook', quantity: 1, status: 'Ativo', classification: 'INFORMÁTICA', invoiceNumber: '10',
    sector: { _id: 's1', name: 'Secretaria' }, location: { _id: 'l1', name: 'Sala 1' }, responsible: { _id: 'r1', name: 'Ana' }, ...o });

describe('Histórico do bem: o que mudou', () => {
    test('bem novo gera um evento de cadastro com o local', () => {
        const [e] = eventosDeMudanca(null, bem());
        assert.strictEqual(e.type, 'cadastro');
        assert.match(e.description, /Secretaria \/ Sala 1/);
    });
    test('sem mudança, sem evento', () => {
        assert.deepStrictEqual(eventosDeMudanca(bem(), bem()), []);
    });
    test('mudar de sala e de setor vira UM evento de localização, com de/para', () => {
        const ev = eventosDeMudanca(bem(), bem({ sector: { _id: 's2', name: 'Biblioteca' }, location: { _id: 'l2', name: 'Sala 2' } }));
        assert.strictEqual(ev.length, 1);
        assert.strictEqual(ev[0].type, 'localizacao');
        assert.match(ev[0].description, /Setor: Secretaria → Biblioteca/);
        assert.match(ev[0].description, /Sala\/local: Sala 1 → Sala 2/);
        assert.deepStrictEqual(ev[0].changes.local, { de: 'Sala 1', para: 'Sala 2' });
    });
    test('só a sala mudou: não fala de setor', () => {
        const [e] = eventosDeMudanca(bem(), bem({ location: { _id: 'l2', name: 'Sala 2' } }));
        assert.doesNotMatch(e.description, /Setor:/);
    });
    test('responsável, situação e baixa são eventos próprios', () => {
        const ev = eventosDeMudanca(bem(), bem({ responsible: { _id: 'r2', name: 'Bia' }, status: 'Manutenção' }));
        assert.deepStrictEqual(ev.map((e) => e.type).sort(), ['responsavel', 'situacao']);
        const [baixa] = eventosDeMudanca(bem(), bem({ status: 'Baixado', notes: 'Quebrado sem conserto' }));
        assert.strictEqual(baixa.type, 'baixa');
        assert.match(baixa.description, /Quebrado sem conserto/);
    });
    test('campos comuns viram "edição" e listam o que mudou', () => {
        const [e] = eventosDeMudanca(bem(), bem({ name: 'Notebook Dell', classification: 'MÓVEIS' }));
        assert.strictEqual(e.type, 'edicao');
        assert.match(e.description, /nome, categoria/);
    });
    test('trocar de ausente para presente (sem local → com local) também aparece', () => {
        const [e] = eventosDeMudanca(bem({ location: null }), bem());
        assert.match(e.description, /não informado → Sala 1/);
    });
});

describe('Conferência de sala: contagens e leitura do QR', () => {
    test('contagens separam esperados, encontrados, faltantes, fora do lugar e desconhecidos', () => {
        const inv = { items: [
            { expected: true, found: true }, { expected: true, found: false }, { expected: true, found: false },
            { expected: false, found: true }, { expected: false, found: true },
        ], unknown: [{ tag: 'x' }] };
        assert.deepStrictEqual(contagens(inv), { esperados: 3, encontrados: 1, faltam: 2, foraDoLugar: 2, desconhecidos: 1 });
    });
    test('extrai o tombamento da URL da plaqueta, com ou sem acento codificado', () => {
        assert.strictEqual(extrairTombamento('http://192.168.0.10:3443/public/patrimonio/1234'), '1234');
        assert.strictEqual(extrairTombamento('https://x.com/public/patrimonio/SE-0007?x=1'), 'SE-0007');
        assert.strictEqual(extrairTombamento('/public/patrimonio/A%2F12'), 'A/12');
    });
    test('digitado ou bipado direto (sem URL) vale como está, aparado', () => {
        assert.strictEqual(extrairTombamento('  5521 '), '5521');
        assert.strictEqual(extrairTombamento(''), '');
        assert.strictEqual(extrairTombamento(null), '');
    });
});
