/** Migrações de dados antigos contra um banco de verdade (roda com GAP_TEST_MONGO). */
require('../config/mongoosePlugins');
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');

const URI = process.env.GAP_TEST_MONGO;

test('backup antigo: os dados são completados sem avisos', { skip: !URI && 'defina GAP_TEST_MONGO' }, async (t) => {
    await mongoose.connect(URI, { dbName: 'gap_mig_test_' + Date.now() });
    t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
    const { normalizeLegacyData } = require('../config/migrations');
    // gravado direto pelo driver, como faz a restauração
    await mongoose.connection.db.collection('products').insertOne({ name: 'Papel', quantity: 3, unit: 'Pacote', minStock: 5 });
    await mongoose.connection.db.collection('orders').insertOne({ status: 'Pendente', items: [], createdAt: new Date() });

    const avisos = [];
    const original = console.warn;
    console.warn = (m) => avisos.push(String(m));
    try { await normalizeLegacyData(); } finally { console.warn = original; }

    assert.deepEqual(avisos, []);
    const produto = await mongoose.connection.db.collection('products').findOne({ name: 'Papel' });
    assert.equal(produto.isActive, true);
    assert.equal(produto.looseQuantity, 0);
    assert.equal((await mongoose.connection.db.collection('orders').findOne({})).number, 1);
});
