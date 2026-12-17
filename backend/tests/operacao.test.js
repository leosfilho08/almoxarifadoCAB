const { test, describe } = require('node:test');
const assert = require('node:assert');
require('../config/mongoosePlugins');
const mongoose = require('mongoose');
const { diasDeRetirada, PADROES } = require('../utils/settings');
const { analisarBackup, parseBackupFiles } = require('../utils/backupRestore');
const { ObjectId } = mongoose.mongo.BSON;

describe('Dias de retirada (configuração)', () => {
    test('padrão é segunda e quinta', () => assert.deepStrictEqual(PADROES.retiradaDias, [1, 4]));
    test('ordena, tira repetidos e aceita texto numérico', () => assert.deepStrictEqual(diasDeRetirada(['4', 1, 1]), [1, 4]));
    test('recusa lista vazia', () => assert.throws(() => diasDeRetirada([]), /ao menos um dia/));
    test('recusa dia fora de 0–6', () => assert.throws(() => diasDeRetirada([7])));
    test('solicitante movimenta direto vem ligado por padrão', () => assert.strictEqual(PADROES.solicitanteMovimentaDireto, true));
});

const doc = (extra = {}) => ({ _id: new ObjectId(), ...extra });

describe('Verificação do backup antes de restaurar (dry-run)', () => {
    test('backup íntegro: sem avisos e conta o que veio', async () => {
        const setor = doc({ name: 'Secretaria' });
        const admin = doc({ username: 'admin', password: 'x', role: 'Admin', isActive: true });
        const prod = doc({ name: 'Papel', quantity: 3, sectorId: setor._id });
        const r = await analisarBackup({ sectors: [setor], users: [admin], products: [prod] }, { db: null });
        assert.deepStrictEqual(r.avisos, []);
        assert.ok(r.ok);
        assert.strictEqual(r.collections.find((c) => c.collection === 'products').received, 1);
    });

    test('aponta _id repetido, usuário sem senha, saldo negativo e tombamento repetido', async () => {
        const id = new ObjectId();
        const r = await analisarBackup({
            users: [doc({ username: 'a', role: 'Admin', isActive: true }), doc({ username: 'b', password: 'x', role: 'Admin', isActive: true })],
            products: [{ _id: id, name: 'A', quantity: -2 }, { _id: id, name: 'A2', quantity: 1 }],
            patrimonies: [doc({ tagNumber: '100' }), doc({ tagNumber: '100' })],
        }, { db: null });
        const txt = r.avisos.map((a) => a.texto).join('\n');
        assert.match(txt, /_id repetido/);
        assert.match(txt, /sem senha/);
        assert.match(txt, /saldo negativo/);
        assert.match(txt, /tombamento repetido/);
        assert.ok(r.ok, 'avisos não bloqueiam; só ausência de admin bloqueia');
    });

    test('referência para registro que não existe (nem no backup) é avisada', async () => {
        const r = await analisarBackup({ users: [doc({ username: 'a', password: 'x', role: 'Admin', isActive: true })], products: [doc({ name: 'X', category: new ObjectId() })] }, { db: null });
        assert.match(r.avisos.map((a) => a.texto).join('\n'), /Referências para registros que não existem/);
    });

    test('sem administrador ativo vira erro', async () => {
        const r = await analisarBackup({ users: [doc({ username: 'a', password: 'x', role: 'Operador', isActive: true })] }, { db: null });
        assert.strictEqual(r.ok, false);
        assert.ok(r.avisos.some((a) => a.nivel === 'erro'));
    });

    test('funciona com o arquivo do Compass de verdade (Extended JSON)', async () => {
        const { collections } = parseBackupFiles([{ name: 'gap.users.json', text: JSON.stringify([{ _id: { $oid: '65a1b2c3d4e5f60718293a4b' }, username: 'admin', password: 'h', role: 'Admin', isActive: true }]) }]);
        const r = await analisarBackup(collections, { db: null });
        assert.ok(r.ok); assert.deepStrictEqual(r.avisos, []);
    });
});
