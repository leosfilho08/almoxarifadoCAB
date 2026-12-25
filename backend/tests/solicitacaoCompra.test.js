/**
 * Solicitação de compra (conferência com o estoque), endereço do fornecedor vindo do XML e roteiro.
 * Parte com banco: GAP_TEST_MONGO=mongodb://127.0.0.1:27018 npm test
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
process.env.GAP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gap-sc-'));
process.env.JWT_SECRET = 'segredo-de-teste-1234567890';
const mongoose = require('mongoose');
const { buscarSemelhantes, paraCliente, podeIr } = require('../utils/solicitacaoCompra');
const { enderecoDaNfe, cepFormatado } = require('../utils/enderecoFornecedor');
const { solicitacaoSchema } = require('../routes/purchaseRequestRoutes');

const URI = process.env.GAP_TEST_MONGO;
const d = URI ? describe : describe.skip;

const catalogo = [
    { _id: 'a'.repeat(24), name: 'Caneta esferográfica azul', description: 'Ponta média 1.0mm', quantity: 40, unit: 'un', photo: { thumbUrl: '/t.jpg', url: '/f.jpg' }, category: { name: 'Papelaria' } },
    { _id: 'b'.repeat(24), name: 'Papel A4 75g resma 500 folhas', description: '', quantity: 0, unit: 'resma', category: { name: 'Papel' } },
    { _id: 'c'.repeat(24), name: 'Grampeador de mesa 26/6', description: 'Metal', aliases: ['grampeador'], quantity: 3, unit: 'un' },
    { _id: 'd'.repeat(24), name: 'Detergente neutro 500ml', quantity: 12, unit: 'un', isActive: false },
];

describe('Solicitação de compra — conferência com o estoque', () => {
    test('item igual ou quase igual aparece com nome, descrição, foto e saldo', () => {
        const r = buscarSemelhantes('caneta azul esferografica', catalogo).map(paraCliente);
        assert.equal(r[0].name, 'Caneta esferográfica azul');
        assert.equal(r[0].description, 'Ponta média 1.0mm');
        assert.equal(r[0].thumbUrl, '/t.jpg');
        assert.equal(r[0].quantity, 40);
        assert.equal(r[0].category, 'Papelaria');
    });
    test('termo curto contido no nome/apelido também acha (grampeador)', () => {
        assert.equal(buscarSemelhantes('grampeador', catalogo)[0].produto.name, 'Grampeador de mesa 26/6');
    });
    test('produto inativo não é sugerido', () => {
        assert.equal(buscarSemelhantes('detergente neutro 500ml', catalogo).length, 0);
    });
    test('item sem relação com o estoque não gera aviso, e texto curto é ignorado', () => {
        assert.equal(buscarSemelhantes('projetor multimídia', catalogo).length, 0);
        assert.equal(buscarSemelhantes('ab', catalogo).length, 0);
    });
    test('item sem foto devolve foto vazia (a tela usa o emoji)', () => {
        assert.equal(paraCliente(buscarSemelhantes('papel a4 resma', catalogo)[0]).photoUrl, '');
    });
    test('transições: aprovada → comprada pode; comprada → qualquer coisa não', () => {
        assert.ok(podeIr('Pendente', 'Aprovada')); assert.ok(podeIr('Aprovada', 'Comprada'));
        assert.ok(!podeIr('Comprada', 'Pendente')); assert.ok(!podeIr('Pendente', 'Comprada'));
    });
    test('validação da solicitação', () => {
        assert.ifError(solicitacaoSchema.validate({ name: 'Cola branca', quantity: 5 }).error);
        assert.ok(solicitacaoSchema.validate({ name: 'ab', quantity: 5 }).error);
        assert.ok(solicitacaoSchema.validate({ name: 'Cola branca', quantity: 0 }).error);
        assert.ifError(solicitacaoSchema.validate({ name: 'Cola', quantity: 1, productId: '', sectorId: '', confirmarDiferente: true }).error || solicitacaoSchema.validate({ name: 'Cola branca', quantity: 1, productId: '', sectorId: '', confirmarDiferente: true }).error);
    });
});

describe('Endereço do fornecedor vindo do XML', () => {
    test('monta o endereço em uma linha', () => {
        assert.equal(enderecoDaNfe({ xLgr: 'Rua da Aurora', nro: '120', xBairro: 'Boa Vista', xMun: 'Recife', UF: 'PE', CEP: '50050000' }), 'Rua da Aurora, 120, Boa Vista, Recife - PE, 50050-000');
    });
    test('inclui complemento e trata sem número', () => {
        assert.equal(enderecoDaNfe({ xLgr: 'Av. Conde da Boa Vista', nro: 'S/N', xCpl: 'Loja 2', xBairro: 'Boa Vista', xMun: 'Recife', UF: 'PE' }), 'Av. Conde da Boa Vista, S/N, Loja 2, Boa Vista, Recife - PE');
    });
    test('sem logradouro não inventa endereço', () => {
        assert.equal(enderecoDaNfe({ xMun: 'Recife', UF: 'PE' }), '');
        assert.equal(enderecoDaNfe(undefined), '');
    });
    test('CEP inválido é descartado', () => { assert.equal(cepFormatado('123'), ''); assert.equal(cepFormatado('50070070'), '50070-070'); });
});

d('Solicitação de compra — API (banco real)', () => {
    let Product, User, PurchaseRequest, ctrl, solicitante, gestor, caneta;
    const chamar = async (fn, req) => {
        let status = 200; let corpo; let erro;
        const res = { status(c) { status = c; return this; }, json(b) { corpo = b; return this; } };
        await fn(req, res, (e) => { erro = e; });
        if (erro) return { status: erro.statusCode || 500, corpo: { message: erro.message } };
        return { status, corpo };
    };
    before(async () => {
        await mongoose.connect(URI, { dbName: 'gap_sc_test_' + Date.now() });
        require('../models/Sector');
        Product = require('../models/Product'); User = require('../models/User'); PurchaseRequest = require('../models/PurchaseRequest');
        ctrl = require('../controllers/purchaseRequestController');
        const { permissionsOf } = require('../config/permissions');
        const mk = async (role, username) => { const u = await User.create({ name: username, username, password: 'x'.repeat(10), role }); return { ...u.toObject(), id: String(u._id), permissions: permissionsOf({ role }) }; };
        solicitante = await mk('Operador', 'maria'); gestor = await mk('Aprovador', 'joao');
        const cat = await require('../models/Category').create({ name: 'Geral' });
        caneta = await Product.create({ name: 'Caneta esferográfica azul', description: 'un', category: cat._id, unit: 'un', quantity: 40, price: 1 });
    });
    after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    test('item parecido sem confirmação → 409 com os itens existentes', async () => {
        const r = await chamar(ctrl.create, { user: solicitante, body: { name: 'Caneta azul esferográfica', quantity: 10 } });
        assert.equal(r.status, 409); assert.equal(r.corpo.code, 'ITEM_EXISTENTE');
        assert.equal(r.corpo.similares[0].name, 'Caneta esferográfica azul');
        assert.equal(await PurchaseRequest.countDocuments(), 0);
    });
    test('confirmando que é diferente, grava como Pendente (solicitante)', async () => {
        const r = await chamar(ctrl.create, { user: solicitante, body: { name: 'Caneta azul esferográfica ponta fina', quantity: 10, confirmarDiferente: true } });
        assert.equal(r.status, 201); assert.equal(r.corpo.status, 'Pendente'); assert.equal(r.corpo.confirmouDiferente, true);
    });
    test('reposição de produto existente liga o produto e dispensa a confirmação', async () => {
        const r = await chamar(ctrl.create, { user: solicitante, body: { name: 'qualquer', quantity: 5, productId: String(caneta._id) } });
        assert.equal(r.status, 201); assert.equal(r.corpo.productId.name, 'Caneta esferográfica azul');
    });
    test('item sem nada parecido grava direto; gestor já cria Aprovada', async () => {
        const r = await chamar(ctrl.create, { user: gestor, body: { name: 'Projetor multimídia', quantity: 1 } });
        assert.equal(r.status, 201); assert.equal(r.corpo.status, 'Aprovada');
    });
    test('solicitante não aprova; só cancela a própria pendente; recusa exige motivo', async () => {
        const pend = await PurchaseRequest.findOne({ status: 'Pendente' });
        assert.equal((await chamar(ctrl.setStatus, { user: solicitante, params: { id: String(pend._id) }, body: { status: 'Aprovada' } })).status, 403);
        assert.equal((await chamar(ctrl.setStatus, { user: gestor, params: { id: String(pend._id) }, body: { status: 'Recusada' } })).status, 400);
        assert.equal((await chamar(ctrl.setStatus, { user: gestor, params: { id: String(pend._id) }, body: { status: 'Recusada', note: 'Já temos em outro setor' } })).corpo.status, 'Recusada');
    });
    test('solicitante só vê as próprias; gestor vê todas', async () => {
        const minhas = await chamar(ctrl.getAll, { user: solicitante, query: {} });
        assert.ok(minhas.corpo.every((r) => r.requestedBy.id === solicitante.id));
        const todas = await chamar(ctrl.getAll, { user: gestor, query: {} });
        assert.ok(todas.corpo.length > minhas.corpo.length);
    });
});
