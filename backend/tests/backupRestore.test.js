const { test, describe } = require('node:test');
const assert = require('node:assert');
require('../config/mongoosePlugins');
const mongoose = require('mongoose');
const { parseBackupFiles, COLLECTIONS } = require('../utils/backupRestore');
const { ObjectId } = mongoose.mongo.BSON;

const oid = '65a1b2c3d4e5f60718293a4b';

describe('Leitura de backups', () => {
    test('arquivo do MongoDB Compass (Extended JSON)', () => {
        const { collections } = parseBackupFiles([{
            name: 'gap.products.json',
            text: JSON.stringify([{ _id: { $oid: oid }, name: 'Papel', quantity: 3, createdAt: { $date: '2026-01-02T10:00:00Z' } }]),
        }]);
        const p = collections.products[0];
        assert.ok(p._id instanceof ObjectId, 'preserva o ObjectId');
        assert.ok(p.createdAt instanceof Date, 'preserva a data');
        assert.strictEqual(p.quantity, 3);
    });

    test('backup antigo do sistema (id em vez de _id)', () => {
        const { collections } = parseBackupFiles([{
            name: 'backup.json',
            text: JSON.stringify({ orders: [{ id: oid, sectorId: oid, createdAt: '2025-03-10T12:00:00.000Z', items: [{ productId: oid, quantity: 2 }] }] }),
        }]);
        const o = collections.orders[0];
        assert.ok(o._id instanceof ObjectId);
        assert.ok(o.items[0].productId instanceof ObjectId, 'converte referências dentro dos itens');
        assert.ok(o.createdAt instanceof Date);
        assert.strictEqual(o.id, undefined);
    });

    test('devoluções mantêm o id e a data', () => {
        const { collections } = parseBackupFiles([{
            name: 'gap.orders.json',
            text: JSON.stringify([{ _id: { $oid: oid }, returns: [{ _id: { $oid: oid }, returnedAt: { $date: '2026-02-01T09:00:00Z' }, items: [{ productId: { $oid: oid }, quantity: 28, unitType: 'fraction' }] }] }]),
        }]);
        const r = collections.orders[0].returns[0];
        assert.ok(r._id instanceof ObjectId);
        assert.ok(r.returnedAt instanceof Date);
        assert.strictEqual(r.items[0].unitType, 'fraction');
    });

    test('arquivo não reconhecido é ignorado e erro é amigável', () => {
        const { ignored } = parseBackupFiles([
            { name: 'gap.products.json', text: '[]' },
            { name: 'qualquer-coisa.json', text: '[]' },
        ]);
        assert.deepStrictEqual(ignored, ['qualquer-coisa.json']);
        assert.throws(() => parseBackupFiles([{ name: 'x.json', text: '[]' }]), /Nenhuma coleção reconhecida/);
    });

    test('contagens de inventário entram no backup e são reconhecidas na restauração', () => {
        assert.ok(COLLECTIONS.stockcounts, 'coleção stockcounts listada no backup');
        const { collections } = parseBackupFiles([{
            name: 'gap.stockcounts.json',
            text: JSON.stringify([{ _id: { $oid: oid }, name: 'Papelaria', status: 'Conciliado', closedAt: { $date: '2026-03-01T12:00:00Z' },
                items: [{ productId: { $oid: oid }, expectedQuantity: 5, countedQuantity: 4, countedBy: { $oid: oid } }] }]),
        }]);
        const c = collections.stockcounts[0];
        assert.ok(c._id instanceof ObjectId);
        assert.ok(c.closedAt instanceof Date);
        assert.ok(c.items[0].countedBy instanceof ObjectId);
        assert.strictEqual(c.items[0].countedQuantity, 4);
    });

    test('todas as coleções do sistema têm rótulo', () => {
        for (const [nome, rotulo] of Object.entries(COLLECTIONS)) assert.ok(rotulo && rotulo.length > 2, nome);
    });
});
