/**
 * "Compra rápida": compra lançada já dando baixa para um setor; nota e fornecedor opcionais.
 * Roda com MongoDB de teste: GAP_TEST_MONGO=mongodb://127.0.0.1:27018 npm test
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-cr-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
const mongoose = require('mongoose');
const { productEntrySchema } = require('../validators/productEntryValidator');

const URI = process.env.GAP_TEST_MONGO;
const d = URI ? describe : describe.skip;

describe('Compra rápida — validação', () => {
    const item = { productId: 'b'.repeat(24), quantity: 2, price: 5 };
    test('sem compraRapida, nota e fornecedor continuam obrigatórios', () => {
        assert.ok(productEntrySchema.validate({ issueDate: '2026-12-10', items: [item] }).error);
    });
    test('com compraRapida, nota e fornecedor são opcionais (vazios também)', () => {
        assert.ifError(productEntrySchema.validate({ compraRapida: true, issueDate: '2026-12-10', items: [item], consumo: { sectorId: 'c'.repeat(24) } }).error);
        assert.ifError(productEntrySchema.validate({ compraRapida: true, invoiceNumber: '', supplierId: '', issueDate: '2026-12-10', items: [item] }).error);
    });
});

d('Compra rápida — lançamento, saldo e relatórios (banco real)', () => {
    let Product, Supplier, Sector, User, Category, ProductEntry, ctrl, motor, usuario, setor, caneta;
    const chamar = async (fn, req) => {
        let status = 200; let corpo; let erro;
        const res = { status(s) { status = s; return this; }, json(b) { corpo = b; return this; }, send(b) { corpo = b; return this; } };
        await fn({ user: { id: String(usuario._id), name: 'Teste', role: 'Admin' }, params: {}, query: {}, headers: {}, ip: '127.0.0.1', ...req }, res, (e) => { erro = e; });
        return { status: erro?.statusCode || status, corpo, erro };
    };
    const saldo = async (id) => (await Product.findById(id).lean()).quantity;
    const corpo = (extra = {}) => ({ compraRapida: true, issueDate: '2026-12-10', items: [{ productId: String(caneta._id), quantity: 3, unitType: 'pack', price: 12 }], consumo: { sectorId: String(setor._id), responsavel: 'Ana' }, ...extra });

    before(async () => {
        await mongoose.connect(`${URI}/gap_test_${Date.now()}`);
        Product = require('../models/Product'); Supplier = require('../models/Supplier'); Sector = require('../models/Sector');
        User = require('../models/User'); Category = require('../models/Category'); ProductEntry = require('../models/ProductEntry');
        ctrl = require('../controllers/productEntryController'); motor = require('../utils/reportEngine');
        usuario = await User.create({ name: 'Teste', username: 'teste', password: require('node:crypto').randomBytes(16).toString('hex'), role: 'Admin' });
        setor = await Sector.create({ name: 'Secretaria' });
        const cat = await Category.create({ name: 'Geral' });
        caneta = await Product.create({ name: 'Caneta azul', description: 'cx', category: cat._id, quantity: 10, unit: 'Caixa', price: 10 });
    });
    after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    test('exige o setor', async () => {
        const r = await chamar(ctrl.create, { body: corpo({ consumo: { responsavel: 'Ana' } }) });
        assert.strictEqual(r.status, 400); assert.match(String(r.erro?.message), /setor/i);
        assert.strictEqual(await ProductEntry.countDocuments(), 0);
    });
    let primeira;
    test('sem nota e sem fornecedor: o sistema numera, usa o fornecedor padrão e não mexe no saldo', async () => {
        const r = await chamar(ctrl.create, { body: corpo() });
        assert.ifError(r.erro); assert.strictEqual(r.status, 201);
        primeira = r.corpo;
        assert.match(primeira.invoiceNumber, /^CR-\d{8}-001$/);
        assert.strictEqual(primeira.compraRapida, true);
        assert.strictEqual(primeira.supplierId.name, 'Compra rápida (sem fornecedor)');
        assert.strictEqual(primeira.items[0].destino, 'consumo', 'todo item vira consumo direto');
        assert.strictEqual(await saldo(caneta._id), 10);
        assert.strictEqual((await Product.findById(caneta._id).lean()).price, 12, 'atualiza o último preço de compra');
    });
    test('a segunda do dia recebe o número seguinte e reaproveita o fornecedor padrão', async () => {
        const r = await chamar(ctrl.create, { body: corpo() });
        assert.ifError(r.erro);
        assert.match(r.corpo.invoiceNumber, /-002$/);
        assert.strictEqual(await Supplier.countDocuments({ name: 'Compra rápida (sem fornecedor)' }), 1);
    });
    test('com nota e fornecedor informados, guarda os dois; item enviado como estoque é forçado a consumo', async () => {
        const forn = await Supplier.create({ name: 'Mercado Y', contactPerson: 'a', phone: '1', email: 'a@a.com' });
        const r = await chamar(ctrl.create, { body: corpo({ invoiceNumber: 'CUP-77', supplierId: String(forn._id), items: [{ productId: String(caneta._id), quantity: 1, price: 9, destino: 'estoque' }] }) });
        assert.ifError(r.erro);
        assert.strictEqual(r.corpo.invoiceNumber, 'CUP-77'); assert.strictEqual(r.corpo.supplierId.name, 'Mercado Y');
        assert.strictEqual(r.corpo.items[0].destino, 'consumo'); assert.strictEqual(await saldo(caneta._id), 10);
    });
    test('Kardex e consumo por setor mostram "Compra rápida" e contam o gasto do setor', async () => {
        const [k] = await motor.kardex({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-31T23:59:59'), productIds: [String(caneta._id)] });
        assert.ok(k.linhas.some((l) => l.tipo === 'CONSUMO DIRETO' && /Compra rápida CR-/.test(l.documento || l.doc || '')), JSON.stringify(k.linhas[0]));
        const c = await motor.consumoPorSetor({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-31T23:59:59') });
        const sec = c.linhas.find((l) => l.setor === 'Secretaria');
        assert.strictEqual(sec.consumoDireto, 3, 'as três compras rápidas são do mesmo setor');
        assert.ok(sec.valor > 0);
    });
    test('editar mantém número e fornecedor quando não vêm, e continua consumo direto', async () => {
        const r = await chamar(ctrl.update, { params: { id: String(primeira._id) }, body: { issueDate: '2026-12-10', items: [{ productId: String(caneta._id), quantity: 5, price: 12, destino: 'estoque' }], consumo: { sectorId: String(setor._id) } } });
        assert.ifError(r.erro);
        const e = await ProductEntry.findById(primeira._id).lean();
        assert.match(e.invoiceNumber, /^CR-/); assert.ok(e.supplierId); assert.strictEqual(e.items[0].destino, 'consumo');
        assert.strictEqual(await saldo(caneta._id), 10);
    });
    test('excluir não estorna estoque (nunca entrou)', async () => {
        const r = await chamar(ctrl.remove, { params: { id: String(primeira._id) } });
        assert.ifError(r.erro); assert.strictEqual(await saldo(caneta._id), 10);
    });
});
