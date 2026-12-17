const { test, describe } = require('node:test');
const assert = require('node:assert');
require('../config/mongoosePlugins');
const StorageLocation = require('../models/StorageLocation');
const Product = require('../models/Product');
const { productEntrySchema } = require('../validators/productEntryValidator');
const { parseBackupFiles, COLLECTIONS } = require('../utils/backupRestore');
const { can, PERMISSIONS: P } = require('../config/permissions');

const oid = '65a1b2c3d4e5f60718293a4b';

describe('Localização física (armário / prateleira)', () => {
    test('o local exige nome e aceita só os tipos conhecidos', () => {
        assert.ok(new StorageLocation({ kind: 'Armário' }).validateSync().errors.name, 'sem nome não vale');
        assert.ok(new StorageLocation({ name: 'A', kind: 'Geladeira' }).validateSync().errors.kind);
        assert.strictEqual(new StorageLocation({ name: 'Armário 7' }).validateSync(), undefined);
        assert.strictEqual(new StorageLocation({ name: 'Armário 7' }).kind, 'Armário', 'tipo padrão');
    });

    test('o produto guarda no máximo um local e começa sem local', () => {
        const p = new Product({ name: 'Papel', description: 'Papel', category: oid });
        assert.strictEqual(p.storageLocation, null);
        assert.ok(Product.schema.path('storageLocation'), 'campo existe');
    });

    test('item da entrada aceita o local (ou vazio)', () => {
        const base = { invoiceNumber: '1', supplierId: oid, issueDate: '2026-12-03' };
        const item = { productId: oid, quantity: 2, price: 1 };
        assert.ok(!productEntrySchema.validate({ ...base, items: [{ ...item, storageLocationId: oid }] }).error);
        assert.ok(!productEntrySchema.validate({ ...base, items: [{ ...item, storageLocationId: '' }] }).error);
        assert.ok(productEntrySchema.validate({ ...base, items: [{ ...item, storageLocationId: 'abc' }] }).error, 'id inválido é recusado');
    });

    test('o backup cobre os locais e as coleções que faltavam', () => {
        for (const nome of ['storagelocations', 'patrimonyevents', 'patrimonymaintenances', 'patrimonyinventories', 'purchaseorders', 'entrydrafts']) {
            assert.ok(Object.hasOwn(COLLECTIONS, nome), nome);
        }
    });

    test('restaurar do Compass preserva o vínculo produto → local', () => {
        const { collections } = parseBackupFiles([
            { name: 'gap.storagelocations.json', text: JSON.stringify([{ _id: { $oid: oid }, name: 'Armário 7', kind: 'Armário' }]) },
            { name: 'gap.products.json', text: JSON.stringify([{ _id: { $oid: '65a1b2c3d4e5f60718293a4c' }, name: 'Papel', storageLocation: { $oid: oid } }]) },
        ]);
        assert.strictEqual(collections.storagelocations.length, 1, 'arquivo de locais reconhecido');
        assert.strictEqual(String(collections.products[0].storageLocation), oid);
    });

    test('só quem gerencia produtos cria ou muda locais', () => {
        assert.ok(can({ role: 'Almoxarife' }, P.PRODUCT_WRITE));
        assert.ok(can({ role: 'Admin' }, P.PRODUCT_WRITE));
        assert.ok(!can({ role: 'Operador' }, P.PRODUCT_WRITE));
        assert.ok(!can({ role: 'Auditor' }, P.PRODUCT_WRITE));
    });
});
