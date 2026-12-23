const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const Patrimony = require('../models/Patrimony');
const ctrl = require('../controllers/patrimonyController');

const res = () => { const r = { code: 200, body: null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
const ID1 = '64b000000000000000000001', ID2 = '64b000000000000000000002';

describe('Patrimônio: marcar etiquetas como impressas', () => {
    let orig, chamada;
    beforeEach(() => { orig = Patrimony.updateMany; chamada = null; Patrimony.updateMany = async (f, u, o) => { chamada = { f, u, o }; return { modifiedCount: f._id.$in.length }; }; });
    afterEach(() => { Patrimony.updateMany = orig; });

    test('grava a data só nos bens informados, sem mexer em updatedAt', async () => {
        const r = res();
        await ctrl.markLabelsPrinted({ body: { ids: [ID1, ID2, ID1] }, user: {} }, r, (e) => { throw e; });
        assert.deepStrictEqual(chamada.f._id.$in, [ID1, ID2]);            // sem duplicados
        assert.ok(chamada.u.$set.labelPrintedAt instanceof Date);
        assert.deepStrictEqual(Object.keys(chamada.u.$set), ['labelPrintedAt']);
        assert.strictEqual(chamada.o.timestamps, false);
        assert.strictEqual(r.body.updated, 2);
    });
    test('ignora ids inválidos e recusa lista vazia', async () => {
        const r = res();
        await ctrl.markLabelsPrinted({ body: { ids: ['abc', '', null] }, user: {} }, r, (e) => { throw e; });
        assert.strictEqual(r.code, 400);
        assert.strictEqual(chamada, null);
        const r2 = res();
        await ctrl.markLabelsPrinted({ body: {}, user: {} }, r2, (e) => { throw e; });
        assert.strictEqual(r2.code, 400);
    });
    test('limita o tamanho do lote', async () => {
        const ids = Array.from({ length: 3001 }, (_, i) => (0x64b000000000000000000000n + BigInt(i)).toString(16).padStart(24, '0'));
        const r = res();
        await ctrl.markLabelsPrinted({ body: { ids }, user: {} }, r, (e) => { throw e; });
        assert.strictEqual(r.code, 400);
    });
    test('o campo existe no modelo e a rota exige permissão de imprimir etiquetas', () => {
        assert.ok(Patrimony.schema.path('labelPrintedAt'));
        const src = require('fs').readFileSync(require('path').join(__dirname, '../routes/patrimonyRoutes.js'), 'utf8');
        assert.match(src, /labels-printed',\s*requirePermission\(PERMISSIONS\.LABEL_PRINT\)/);
    });
});
