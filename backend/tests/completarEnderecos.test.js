const test = require('node:test');
const assert = require('node:assert/strict');
const { completarEnderecos } = require('../utils/completarEnderecos');

const f = (id, cnpj, address = '', extra = {}) => ({ _id: id, name: `Forn ${id}`, cnpj, address, ...extra });
const semEspera = { dormir: async () => {}, espera: 0 };

test('preenche só quem está sem endereço, tem CNPJ completo e está ativo', async () => {
    const gravados = [];
    const consultados = [];
    const r = await completarEnderecos({
        fornecedores: [f('1', '11.111.111/0001-11'), f('2', '22.222.222/0001-22', 'Rua já digitada, 10'), f('3', ''), f('4', '33.333.333/0001-33', '', { isActive: false }), f('5', '123')],
        lookup: async (c) => { consultados.push(c); return { found: true, address: 'Rua da Aurora, 120, Boa Vista, Recife, PE' }; },
        salvar: async (forn, end) => gravados.push([forn._id, end]), ...semEspera,
    });
    assert.deepEqual(consultados, ['11.111.111/0001-11']);
    assert.deepEqual(gravados, [['1', 'Rua da Aurora, 120, Boa Vista, Recife, PE']]);
    assert.equal(r.resultados[0].situacao, 'preenchido');
    assert.equal(r.semCnpj, 2); // o 3 (vazio) e o 5 (CNPJ incompleto); o inativo não conta
    assert.equal(r.restantes, 0);
});

test('respeita o limite do lote e informa quantos faltam', async () => {
    const lista = ['1', '2', '3', '4', '5'].map((i) => f(i, `${i}`.repeat(14)));
    const r = await completarEnderecos({ fornecedores: lista, lookup: async () => ({ found: true, address: 'X' }), salvar: async () => {}, limite: 2, ...semEspera });
    assert.equal(r.resultados.length, 2);
    assert.equal(r.restantes, 3);
});

test('quem não deu certo pode ser ignorado na rodada seguinte (não trava o laço)', async () => {
    const lista = [f('1', '1'.repeat(14)), f('2', '2'.repeat(14))];
    const lookup = async (c) => (c[0] === '1' ? { found: false, message: 'CNPJ não encontrado na base pública da Receita.' } : { found: true, address: 'Rua B, 2' });
    const gravados = [];
    const salvar = async (forn) => gravados.push(forn._id);
    const um = await completarEnderecos({ fornecedores: lista, lookup, salvar, limite: 1, ...semEspera });
    assert.equal(um.resultados[0].situacao, 'nao-encontrado');
    const dois = await completarEnderecos({ fornecedores: lista, lookup, salvar, limite: 1, ignorar: ['1'], ...semEspera });
    assert.equal(dois.resultados[0].situacao, 'preenchido');
    assert.deepEqual(gravados, ['2']);
    assert.equal(dois.restantes, 0);
});

test('sem internet ou serviço fora do ar: para na hora, sem marcar o fornecedor como não encontrado', async () => {
    const lista = [f('1', '1'.repeat(14)), f('2', '2'.repeat(14))];
    const gravados = [];
    const r = await completarEnderecos({
        fornecedores: lista, lookup: async () => ({ found: false, message: 'Não foi possível consultar o CNPJ (servidor sem internet ou serviço fora do ar).' }),
        salvar: async (x) => gravados.push(x), ...semEspera,
    });
    assert.equal(gravados.length, 0);
    assert.equal(r.resultados.length, 0);
    assert.match(r.interrompido, /sem internet/);
    assert.equal(r.restantes, 2);
});

test('CNPJ que a Receita não traz com endereço fica como "sem endereço" e nada é gravado', async () => {
    const gravados = [];
    const r = await completarEnderecos({ fornecedores: [f('1', '1'.repeat(14))], lookup: async () => ({ found: true, address: '' }), salvar: async (x) => gravados.push(x), ...semEspera });
    assert.equal(r.resultados[0].situacao, 'sem-endereco');
    assert.equal(gravados.length, 0);
});

test('pausa entre as consultas (a base pública limita o ritmo)', async () => {
    const pausas = [];
    await completarEnderecos({ fornecedores: [f('1', '1'.repeat(14)), f('2', '2'.repeat(14))], lookup: async () => ({ found: true, address: 'X' }), salvar: async () => {}, espera: 300, dormir: async (ms) => pausas.push(ms) });
    assert.deepEqual(pausas, [300, 300]);
});
