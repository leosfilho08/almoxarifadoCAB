const test = require('node:test');
const assert = require('node:assert');
const { lerArquivoEnderecos, aplicarEnderecos } = require('../utils/importarEnderecos');

test('lê CSV com ponto e vírgula, BOM, aspas e cabeçalho', () => {
    const l = lerArquivoEnderecos('\uFEFFcnpj;nome;endereco\r\n"00.000.000/0001-91";"BANCO; DO BRASIL";"SBS Quadra 4, Brasília - DF, 70092-900"\r\n11222333000144;X;Rua A, 1\r\n');
    assert.deepStrictEqual(l.map((x) => x.cnpj), ['00000000000191', '11222333000144']);
    assert.strictEqual(l[0].address, 'SBS Quadra 4, Brasília - DF, 70092-900');
});
test('lê arquivo sem cabeçalho e com vírgula', () => {
    const l = lerArquivoEnderecos('00000000000191,Rua B 10');
    assert.deepStrictEqual(l, [{ cnpj: '00000000000191', address: 'Rua B 10' }]);
});
test('só preenche endereço vazio de fornecedor ativo e conta o resto', async () => {
    const gravados = [];
    const forn = [
        { _id: 1, name: 'A', cnpj: '00.000.000/0001-91', address: '', isActive: true },
        { _id: 2, name: 'B', cnpj: '11222333000144', address: 'Já digitado', isActive: true },
        { _id: 3, name: 'C', cnpj: '55666777000188', address: '', isActive: false },
    ];
    const linhas = [
        { cnpj: '00000000000191', address: 'Rua Nova, 100, Recife - PE' },
        { cnpj: '11222333000144', address: 'Outra rua, 5, Recife - PE' },
        { cnpj: '55666777000188', address: 'Rua Inativa 9, Recife - PE' },
        { cnpj: '99999999000199', address: 'Rua Sem Dono 1, Recife - PE' },
        { cnpj: '123', address: 'x' },
    ];
    const r = await aplicarEnderecos({ fornecedores: forn, linhas, salvar: async (f, a) => gravados.push([f._id, a]) });
    assert.deepStrictEqual(gravados, [[1, 'Rua Nova, 100, Recife - PE']]);
    assert.deepStrictEqual({ p: r.preenchidos, j: r.jaTinham, n: r.naoEncontrados, i: r.invalidos }, { p: 1, j: 2, n: 1, i: 1 });
});
