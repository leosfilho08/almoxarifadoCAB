/**
 * Integração com banco real: mesclar produtos semelhantes mantém TODAS as notas no produto final,
 * e o inventário contábil filtra por nota fiscal vinculada.
 * Só roda com um MongoDB de teste: GAP_TEST_MONGO=mongodb://127.0.0.1:27018 npm test
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');

const URI = process.env.GAP_TEST_MONGO;
const d = URI ? describe : describe.skip;

d('Mesclagem e filtro por nota fiscal (banco real)', () => {
    let Product, ProductEntry, motor, mesclar, cat, user, forn;
    const novoProduto = (name, extra = {}) => Product.create({ name, description: name, category: cat, unit: 'Unidade', quantity: 0, price: 10, ...extra });
    const nota = (numero, itens, dia) => ProductEntry.create({ invoiceNumber: numero, supplierId: forn, issueDate: new Date(`2026-11-${dia}T12:00:00`), items: itens, registeredByUserId: user });

    before(async () => {
        await mongoose.connect(`${URI}/gap_test_${Date.now()}`);
        ['Category', 'Supplier', 'Sector', 'User', 'Order', 'StockCount'].forEach((m) => require('../models/' + m));
        Product = require('../models/Product'); ProductEntry = require('../models/ProductEntry');
        motor = require('../utils/reportEngine'); ({ mesclar } = require('../utils/duplicates'));
        cat = new mongoose.Types.ObjectId(); user = new mongoose.Types.ObjectId(); forn = new mongoose.Types.ObjectId();
    });
    after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    test('duas notas, uma em cada cadastro: depois de mesclar, as duas ficam no produto que permanece', async () => {
        const a = await novoProduto('ALCOOL LIQ. 05L 70 - FACILITA', { quantity: 1, price: 39.9 });
        const b = await novoProduto('ALCOOL LIQ. 05 LT', { quantity: 2, price: 35 });
        await nota('1001', [{ productId: a._id, quantity: 1, price: 39.9 }], '05');
        await nota('1002', [{ productId: b._id, quantity: 2, price: 35 }], '10');

        const r = await mesclar({ manterId: String(b._id), mesclarIds: [String(a._id)] });
        assert.strictEqual(r.notasVinculadas, 2, 'as duas notas apontam para o produto final');
        assert.strictEqual(r.estoqueFinal.quantity, 3, 'estoque soma');
        assert.strictEqual(await ProductEntry.countDocuments({ 'items.productId': a._id }), 0, 'nada aponta para o cadastro mesclado');
        const velho = await Product.findById(a._id);
        assert.strictEqual(velho.isActive, false); assert.strictEqual(String(velho.mergedInto), String(b._id));
    });

    test('inventário contábil: com nota / sem nota / todos', async () => {
        const comNota = await novoProduto('Fita com nota', { quantity: 5 });
        await novoProduto('Item importado de planilha', { quantity: 7 });
        await nota('2001', [{ productId: comNota._id, quantity: 5, price: 3 }], '12');
        const args = { inicio: new Date('2026-11-01T00:00:00'), fim: new Date('2026-11-30T23:59:59'), mostrar: 'stock' };
        const nomes = async (notaFiscal) => (await motor.inventarioContabil({ ...args, notaFiscal })).blocos[0].linhas.map((l) => l.nome);
        const com = await nomes('com'); const sem = await nomes('sem'); const todos = await nomes('all');
        assert.ok(com.includes('Fita com nota') && !com.includes('Item importado de planilha'));
        assert.deepStrictEqual(sem, ['Item importado de planilha']);
        assert.strictEqual(todos.length, com.length + sem.length);
        const linha = (await motor.inventarioContabil({ ...args, notaFiscal: 'com' })).blocos[0].linhas.find((l) => l.nome === 'Fita com nota');
        assert.strictEqual(linha.notas, 1);
        assert.deepStrictEqual(linha.notasNumeros, ['2001'], 'traz o número da nota');
    });
});
