/**
 * "Uso e consumo" (consumo direto): a compra entra e sai no mesmo ato, só para controle.
 * Roda com um MongoDB de teste: GAP_TEST_MONGO=mongodb://127.0.0.1:27018 npm test
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-cd-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
const mongoose = require('mongoose');
const { productEntrySchema } = require('../validators/productEntryValidator');
const { soEstoque, temConsumo } = require('../utils/consumoDireto');

const URI = process.env.GAP_TEST_MONGO;
const d = URI ? describe : describe.skip;

describe('Uso e consumo — regras puras e validação', () => {
    const base = { invoiceNumber: '1', supplierId: 'a'.repeat(24), issueDate: '2026-12-10', items: [{ productId: 'b'.repeat(24), quantity: 2, price: 5 }] };
    test('item sem destino vale "estoque"', () => {
        const { value, error } = productEntrySchema.validate(base);
        assert.ifError(error);
        assert.strictEqual(value.items[0].destino, 'estoque');
    });
    test('aceita destino consumo com setor, responsável, motivo e data', () => {
        const { error } = productEntrySchema.validate({ ...base, items: [{ ...base.items[0], destino: 'consumo' }], consumo: { sectorId: 'c'.repeat(24), responsavel: 'Ana', motivo: 'Evento', data: '2026-12-09' } });
        assert.ifError(error);
    });
    test('recusa destino desconhecido', () => {
        const { error } = productEntrySchema.validate({ ...base, items: [{ ...base.items[0], destino: 'doacao' }] });
        assert.ok(error);
    });
    test('soEstoque tira só os itens de consumo', () => {
        const itens = [{ productId: 1, destino: 'consumo' }, { productId: 2 }, { productId: 3, destino: 'estoque' }];
        assert.deepStrictEqual(soEstoque(itens).map((i) => i.productId), [2, 3]);
        assert.strictEqual(temConsumo(itens), true);
        assert.strictEqual(temConsumo([{ productId: 2 }]), false);
    });
});

d('Uso e consumo — lançamento, saldo e relatórios (banco real)', () => {
    let Product, Supplier, Sector, User, Category, ProductEntry, ctrl, motor, usuario, setor, fornecedor, caneta, papel;
    const chamar = async (fn, req) => {
        let status = 200; let corpo; let erro;
        const res = { status(s) { status = s; return this; }, json(b) { corpo = b; return this; }, send(b) { corpo = b; return this; } };
        await fn({ user: { id: String(usuario._id), name: 'Teste', role: 'Admin' }, params: {}, query: {}, headers: {}, ip: '127.0.0.1', ...req }, res, (e) => { erro = e; });
        return { status: erro?.statusCode || status, corpo, erro };
    };
    const saldo = async (id) => (await Product.findById(id).lean()).quantity;

    before(async () => {
        await mongoose.connect(`${URI}/gap_test_${Date.now()}`);
        Product = require('../models/Product'); Supplier = require('../models/Supplier'); Sector = require('../models/Sector');
        User = require('../models/User'); Category = require('../models/Category'); ProductEntry = require('../models/ProductEntry');
        ctrl = require('../controllers/productEntryController'); motor = require('../utils/reportEngine');
        usuario = await User.create({ name: 'Teste', username: 'teste', password: require('node:crypto').randomBytes(16).toString('hex'), role: 'Admin' });
        setor = await Sector.create({ name: 'Secretaria' });
        fornecedor = await Supplier.create({ name: 'Papelaria X', contactPerson: 'a', phone: '1', email: 'a@a.com' });
        const cat = await Category.create({ name: 'Geral' });
        caneta = await Product.create({ name: 'Caneta azul', description: 'cx', category: cat._id, quantity: 10, unit: 'Caixa', price: 10 });
        papel = await Product.create({ name: 'Papel A4', description: 'pct', category: cat._id, quantity: 5, unit: 'Pacote', price: 20 });
    });
    after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    const corpoEntrada = (extra = {}) => ({
        invoiceNumber: '100', supplierId: String(fornecedor._id), issueDate: '2026-12-10',
        items: [
            { productId: String(caneta._id), quantity: 4, unitType: 'pack', price: 12, destino: 'consumo' },
            { productId: String(papel._id), quantity: 3, unitType: 'pack', price: 22 },
        ],
        consumo: { sectorId: String(setor._id), responsavel: 'Ana', motivo: 'Prova final', data: '2026-12-10' },
        ...extra,
    });

    let entradaId;
    test('exige o setor quando há item de consumo', async () => {
        const r = await chamar(ctrl.create, { body: corpoEntrada({ consumo: { responsavel: 'Ana' } }) });
        assert.strictEqual(r.status, 400);
        assert.match(String(r.erro?.message || r.corpo?.message), /setor/i);
        assert.strictEqual(await ProductEntry.countDocuments(), 0);
        assert.strictEqual(await saldo(caneta._id), 10);
    });
    test('lança: item de consumo não muda o saldo, o de estoque sim; preço da última compra atualiza nos dois', async () => {
        const r = await chamar(ctrl.create, { body: corpoEntrada() });
        assert.ifError(r.erro); assert.strictEqual(r.status, 201);
        entradaId = String(r.corpo._id);
        assert.strictEqual(await saldo(caneta._id), 10, 'consumo direto não entra no estoque');
        assert.strictEqual(await saldo(papel._id), 8);
        assert.strictEqual((await Product.findById(caneta._id).lean()).price, 12);
        const e = await ProductEntry.findById(entradaId).lean();
        assert.strictEqual(e.items[0].destino, 'consumo'); assert.strictEqual(e.items[1].destino, 'estoque');
        assert.strictEqual(String(e.consumo.sectorId), String(setor._id)); assert.strictEqual(e.consumo.responsavel, 'Ana');
    });
    test('Kardex mostra a entrada e a saída "consumo direto" com o setor; o saldo fica igual', async () => {
        const [k] = await motor.kardex({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-31T23:59:59'), productIds: [String(caneta._id)] });
        assert.deepStrictEqual(k.linhas.map((l) => l.tipo), ['ENTRADA', 'CONSUMO DIRETO']);
        assert.strictEqual(k.linhas[0].entrada, 4); assert.strictEqual(k.linhas[1].saida, 4);
        assert.strictEqual(k.linhas[1].origemDestino, 'Secretaria');
        assert.strictEqual(k.saldoInicial, 10); assert.strictEqual(k.saldoFinal, 10);
    });
    test('consumo por setor e inventário contam a saída direta', async () => {
        const c = await motor.consumoPorSetor({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-31T23:59:59') });
        const sec = c.linhas.find((l) => l.setor === 'Secretaria');
        assert.ok(sec); assert.strictEqual(sec.consumoDireto, 1); assert.strictEqual(sec.quantidade, 4); assert.strictEqual(sec.valor, 48);
        const inv = await motor.inventarioContabil({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-31T23:59:59'), mostrar: 'all' });
        const lc = inv.blocos[0].linhas.find((l) => l.nome === 'Caneta azul');
        assert.strictEqual(lc.entradas, 4); assert.strictEqual(lc.saidas, 4); assert.strictEqual(lc.saldoFinal, 10);
    });
    test('data do consumo posterior à entrada vale para o setor', async () => {
        await ProductEntry.updateOne({ _id: entradaId }, { $set: { 'consumo.data': new Date('2026-12-20T12:00:00') } });
        const antes = await motor.consumoPorSetor({ inicio: new Date('2026-12-01'), fim: new Date('2026-12-15T23:59:59') });
        assert.strictEqual(antes.linhas.find((l) => l.setor === 'Secretaria'), undefined);
        const depois = await motor.consumoPorSetor({ inicio: new Date('2026-12-16'), fim: new Date('2026-12-31T23:59:59') });
        assert.strictEqual(depois.linhas.find((l) => l.setor === 'Secretaria').quantidade, 4);
    });
    test('editar: trocar item de consumo para estoque soma ao saldo; voltar tira', async () => {
        const itens = (destino) => [{ productId: String(caneta._id), quantity: 4, unitType: 'pack', price: 12, destino }, { productId: String(papel._id), quantity: 3, unitType: 'pack', price: 22 }];
        let r = await chamar(ctrl.update, { params: { id: entradaId }, body: { ...corpoEntrada(), items: itens('estoque'), consumo: undefined } });
        assert.ifError(r.erro);
        assert.strictEqual(await saldo(caneta._id), 14);
        r = await chamar(ctrl.update, { params: { id: entradaId }, body: { ...corpoEntrada(), items: itens('consumo') } });
        assert.ifError(r.erro);
        assert.strictEqual(await saldo(caneta._id), 10);
        assert.strictEqual(await saldo(papel._id), 8, 'o item de estoque não duplica ao editar');
    });
    test('excluir a entrada desfaz só o que entrou no estoque', async () => {
        const r = await chamar(ctrl.remove, { params: { id: entradaId } });
        assert.ifError(r.erro);
        assert.strictEqual(await saldo(caneta._id), 10);
        assert.strictEqual(await saldo(papel._id), 5);
    });
    test('importação (XML/cupom/Notas da Receita): consumo não entra no estoque e exige setor', async () => {
        const xml = require('../controllers/xmlImportController');
        const corpo = (consumo) => ({
            invoice: { number: '555', issueDate: '2026-12-10', documentType: 'NFC-e', accessKey: '', totalValue: 70 },
            supplier: { id: String(fornecedor._id) },
            items: [{ productId: String(caneta._id), quantity: 2, price: 15, destino: 'consumo' }, { productId: String(papel._id), quantity: 2, price: 20 }],
            consumo,
        });
        let r = await chamar(xml.finalizeImport, { body: corpo({}) });
        assert.strictEqual(r.status, 400);
        assert.strictEqual(await saldo(caneta._id), 10);
        r = await chamar(xml.finalizeImport, { body: corpo({ sectorId: String(setor._id), motivo: 'Já usado' }) });
        assert.strictEqual(r.status, 201, JSON.stringify(r.corpo || r.erro?.message));
        assert.strictEqual(await saldo(caneta._id), 10);
        assert.strictEqual(await saldo(papel._id), 7);
        assert.strictEqual((await Product.findById(caneta._id).lean()).price, 15);
    });
});
