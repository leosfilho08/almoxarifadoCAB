/** Diagnóstico geral. Parte com banco: GAP_TEST_MONGO=mongodb://127.0.0.1:27099 npm test */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-diag-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
const mongoose = require('mongoose');
const { diagnosticar, dadosSemVolume } = require('../utils/diagnostico');

test('pasta de dados: só é persistente se estiver num volume', () => {
    const base = 'overlay / overlay rw 0 0\n';
    assert.equal(dadosSemVolume('/dados', base), true);
    assert.equal(dadosSemVolume('/dados', `${base}/dev/sda1 /dados ext4 rw 0 0\n`), false);
});

const URI = process.env.GAP_TEST_MONGO;
(URI ? describe : describe.skip)('diagnóstico com banco', () => {
    before(async () => { await mongoose.connect(URI, { dbName: 'gap_diagnostico_teste' }); await mongoose.connection.db.dropDatabase(); });
    after(async () => { await mongoose.connection.db.dropDatabase(); await mongoose.disconnect(); });

    test('acha saldo negativo e senha padrão, sem alterar o banco', async () => {
        const db = mongoose.connection.db;
        await db.collection('products').insertOne({ name: 'Cola', quantity: -1, unit: 'un', reservedUnits: 0 });
        await db.collection('users').insertOne({ name: 'A', username: 'admin', role: 'Admin', password: require('bcryptjs').hashSync('admin', 4) });
        const antes = JSON.stringify(await db.collection('products').find().toArray());
        const r = await diagnosticar();
        const ids = r.problemas.map((p) => p.id);
        assert.ok(ids.includes('estoque-negativo'));
        assert.ok(ids.includes('senha-padrao'));
        assert.ok(!ids.includes('reserva-divergente'));
        assert.ok(!r.problemas.some((p) => p.titulo.startsWith('Não foi possível verificar')));
        assert.equal(JSON.stringify(await db.collection('products').find().toArray()), antes);
    });
});
