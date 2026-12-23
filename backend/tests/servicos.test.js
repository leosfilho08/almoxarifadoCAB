const test = require('node:test');
const assert = require('node:assert');
const { limpar, faltaParaFinalizar, avisosServico } = require('../utils/servicos');
const ServiceReport = require('../models/ServiceReport');
const ctrl = require('../controllers/serviceReportController');

const completo = { type: 'climatizacao', serviceDate: '2026-12-10', company: 'Frio Bom', technician: 'João', summary: 'Limpeza', checklist: [{ item: 'Filtros', result: 'Conforme' }] };

test('limpar ignora campos estranhos, imagem inválida e linhas vazias', () => {
    const r = limpar({ type: 'xyz', status: 'Finalizado', number: 'RS-1', cost: -5, photos: [{ image: 'javascript:alert(1)' }, { image: 'data:image/png;base64,AAAA' }], items: [{}, { identification: 'AC-01' }], pendings: [{ description: '' }] });
    assert.equal(r.type, 'outro');
    assert.equal(r.status, undefined);
    assert.equal(r.number, undefined);
    assert.equal(r.cost, 0);
    assert.equal(r.photos.length, 1);
    assert.equal(r.items.length, 1);
    assert.equal(r.pendings.length, 0);
});

test('só finaliza relatório completo', () => {
    assert.deepEqual(faltaParaFinalizar(limpar(completo)), []);
    const falta = faltaParaFinalizar(limpar({ type: 'elevador', checklist: [{ item: 'Portas' }, { item: 'Freio', result: 'Não conforme' }] }));
    assert.match(falta.join('; '), /data do serviço/);
    assert.match(falta.join('; '), /1 item\(ns\) do checklist sem resposta/);
    assert.match(falta.join('; '), /Não conforme/);
});

test('aviso considera só o relatório mais recente de cada serviço', () => {
    const avisos = avisosServico([
        { _id: 'a', type: 'climatizacao', serviceDate: '2026-10-01', nextDate: '2026-11-01' },
        { _id: 'b', type: 'climatizacao', serviceDate: '2026-12-01', nextDate: '2027-01-01' },
        { _id: 'c', type: 'elevador', serviceDate: '2026-11-01', nextDate: '2026-12-01' },
        { _id: 'd', type: 'caixa_dagua', serviceDate: '2026-07-01', nextDate: '2026-12-28' },
    ], new Date('2026-12-23T12:00:00Z'));
    assert.deepEqual(avisos.map((a) => [a.tipo, a.titulo]), [['erro', 'Serviço atrasado'], ['aviso', 'Serviço a vencer']]);
});

const chamar = async (fn, req) => {
    let status = 200; let corpo; let falha;
    await fn({ user: { id: '507f1f77bcf86cd799439011', name: 'Léo' }, params: {}, body: {}, ...req }, { status(s) { status = s; return this; }, json(c) { corpo = c; } }, (e) => { falha = e; });
    return { status, corpo, falha };
};

test('finalizado não é editado nem apagado: só cancelado com motivo', async () => {
    const original = ServiceReport.findById;
    let apagou = false;
    const doc = { _id: 'x', number: 'RS-2026-0001', type: 'elevador', status: 'Finalizado', set(d) { Object.assign(this, d); }, save: async () => {}, deleteOne: async () => { apagou = true; }, toObject() { return { number: this.number, status: this.status }; } };
    ServiceReport.findById = async () => doc;
    try {
        assert.equal((await chamar(ctrl.update, { body: completo })).falha.statusCode, 409);
        assert.equal((await chamar(ctrl.cancel, { body: {} })).falha.statusCode, 400);
        assert.equal((await chamar(ctrl.cancel, { body: { reason: 'lançado errado' } })).corpo.status, 'Cancelado');
        assert.equal(apagou, false);
    } finally { ServiceReport.findById = original; }
});

test('planta do mapa: só nomes curtos e posições, pavimento sem aparelho sai', () => {
    const { limpar } = require('../utils/servicos');
    const r = limpar({ type: 'climatizacao', plans: [
        { name: 'Térreo', w: 1160, h: 600, rooms: [{ name: 'Sala', x: '10', y: -5, w: 100, h: 50, extra: 1 }], units: [{ tag: 'AC-01', x: 20, y: 30, done: 1 }] },
        { name: 'Vazio', units: [] },
    ] });
    assert.equal(r.plans.length, 1);
    assert.deepEqual(r.plans[0].rooms[0], { name: 'Sala', kind: '', x: 10, y: 0, w: 100, h: 50, dx: 0, dy: 0 });
    assert.equal(r.plans[0].units[0].done, true);
});
