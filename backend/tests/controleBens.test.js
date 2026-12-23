const test = require('node:test');
const assert = require('node:assert');
const { distribuir, diasPara, dataDeValidade } = require('../utils/validade');
const { fimDoDia, diasDeAtraso } = require('../utils/emprestimos');
const { avisosEmprestimo, avisosGarantia, avisosValidade } = require('../utils/avisosControle');
const { diferenca } = require('../controllers/patrimonyTermController');
const { criarNumerado } = require('../utils/numeracao');
const { eventosDeMudanca } = require('../utils/patrimonyHistory');

const AGORA = new Date('2026-12-23T15:00:00Z');
const lote = (id, data, quantity) => ({ _id: id, productId: 'p', expiryDate: dataDeValidade(data), quantity });

test('o saldo da prateleira pertence aos lotes que vencem mais tarde', () => {
    const r = distribuir([lote('a', '2026-12-30', 10), lote('b', '2027-06-01', 10), lote('c', '2027-01-05', 10)], new Map([['p', 15]]), AGORA);
    assert.deepEqual(r.map((l) => [l._id, l.remaining, l.state]), [['a', 0, 'vencendo'], ['c', 5, 'vencendo'], ['b', 10, 'ok']]);
});

test('dias até vencer contam pelo calendário e datas impossíveis são recusadas', () => {
    assert.equal(diasPara(dataDeValidade('2026-12-23'), AGORA), 0);
    assert.equal(diasPara(dataDeValidade('2026-12-22'), AGORA), -1);
    assert.equal(dataDeValidade('2026-02-30'), null);
    assert.equal(fimDoDia('2026-13-01'), null);
});

test('empréstimo só atrasa depois do fim do dia combinado', () => {
    const dueAt = fimDoDia('2026-12-23');
    assert.equal(diasDeAtraso({ dueAt }, AGORA), 0);
    assert.equal(diasDeAtraso({ dueAt }, new Date('2026-12-25T12:00:00Z')), 2);
    assert.equal(diasDeAtraso({ dueAt, returnedAt: AGORA }, new Date('2027-01-25T12:00:00Z')), 0);
});

test('avisos apontam para as telas certas e ignoram o que já acabou', () => {
    const [e] = avisosEmprestimo([{ _id: 1, number: 'EMP-2026-0001', tagNumber: '10', name: 'Projetor', borrowerName: 'Ana', dueAt: fimDoDia('2026-12-20') }], AGORA);
    assert.equal(e.link, 'patrimony-loans');
    assert.match(e.mensagem, /atrasado/);
    assert.equal(avisosGarantia([{ _id: 1, name: 'TV', tagNumber: '5', warrantyUntil: dataDeValidade('2027-01-10') }, { _id: 2, warrantyUntil: dataDeValidade('2028-01-01') }], AGORA)[0].titulo, 'Garantia terminando');
    const avisos = avisosValidade([{ _id: 'a', state: 'vencido', remaining: 0 }, { _id: 'b', state: 'vencendo', remaining: 2, productName: 'Álcool', unit: 'Un', expiryDate: dataDeValidade('2027-01-02') }], AGORA);
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].link, 'validity');
});

test('termo aponta o que entrou e o que saiu depois da assinatura', () => {
    assert.deepEqual(diferenca([{ patrimonyId: 'a' }, { patrimonyId: 'b' }], [{ _id: 'b' }, { _id: 'c' }, { _id: 'd' }]), { entraram: 2, sairam: 1 });
});

test('numeração continua do último e repete só quando o número colide', async () => {
    const ano = new Date().getFullYear();
    const feitos = [];
    let falhas = 1;
    const Model = {
        findOne: () => ({ sort: () => ({ select: () => ({ lean: async () => ({ number: `TR-${ano}-0007` }) }) }) }),
        create: async (d) => { if (falhas-- > 0) throw Object.assign(new Error('dup'), { code: 11000, keyPattern: { number: 1 } }); feitos.push(d.number); return d; },
    };
    await criarNumerado(Model, 'TR', {});
    assert.deepEqual(feitos, [`TR-${ano}-0009`]);
    Model.create = async () => { throw Object.assign(new Error('dup'), { code: 11000, keyPattern: { patrimonyId: 1 } }); };
    await assert.rejects(criarNumerado(Model, 'EMP', {}), /dup/);
});

test('mudança de garantia entra no histórico do bem', () => {
    const [ev] = eventosDeMudanca({ status: 'Ativo' }, { status: 'Ativo', warrantyUntil: dataDeValidade('2027-03-01') });
    assert.match(ev.description, /garantia/);
});
