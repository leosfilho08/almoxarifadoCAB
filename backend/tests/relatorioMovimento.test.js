/** Relatório de movimentação (caminho de cálculo em JavaScript), com os modelos simulados. */
const test = require('node:test');
const assert = require('node:assert');

const id = (n) => String(n).padStart(24, '0');
const consulta = (dados) => { const q = { select: () => q, populate: () => q, lean: async () => structuredClone(dados) }; return q; };
const semAgregacao = () => { throw new Error('agregação indisponível'); };

const Order = require('../models/Order'), ProductEntry = require('../models/ProductEntry'), Product = require('../models/Product');
const StockCount = require('../models/StockCount'), Sector = require('../models/Sector'), User = require('../models/User'), Supplier = require('../models/Supplier');

const dia = (d) => new Date(`2026-03-${d}T15:00:00Z`);
const produtos = [{ _id: id(1), name: 'Papel A4', unit: 'Pacote', price: 25, quantity: 10, fractionUnit: 'Folha', unitsPerPack: 500, category: id(9) }];
const pedidos = [{ _id: id(2), status: 'Autorizado', sectorId: id(3), createdBy: id(4), stockReleasedAt: dia('10'),
    items: [{ productId: id(1), quantity: 2 }, { productId: id(1), quantity: 250, unitType: 'fraction' }],
    returns: [{ returnedAt: dia('12'), reason: 'sobrou', items: [{ productId: id(1), quantity: 1 }] }] }];
const notas = [
    { _id: id(5), issueDate: dia('05'), invoiceNumber: '100', supplierId: id(6), items: [{ productId: id(1), quantity: 20, price: 20 }] },
    { _id: id(7), issueDate: dia('08'), invoiceNumber: '101', supplierId: id(6), consumo: { sectorId: id(3), responsavel: 'Ana' },
        items: [{ productId: id(1), quantity: 3, price: 20, destino: 'consumo' }] },
];

Order.find = () => consulta(pedidos);
Order.aggregate = semAgregacao; ProductEntry.aggregate = semAgregacao;
ProductEntry.find = () => consulta(notas);
Product.find = () => consulta(produtos);
Sector.find = () => consulta([{ _id: id(3), name: 'Secretaria' }]);
User.find = () => consulta([{ _id: id(4), name: 'Maria' }]);
Supplier.find = () => consulta([{ _id: id(6), name: 'Papelaria' }]);
StockCount.find = () => consulta([{ _id: id(8), name: 'Inventário', closedAt: dia('20'),
    items: [{ productId: produtos[0], appliedAt: dia('20'), expectedQuantity: 10, appliedQuantity: 9 }] }]);

const controller = require('../controllers/reportController');

async function chamar(handler, query) {
    let corpo; let erro;
    const aviso = console.warn; console.warn = () => {};
    try { await handler({ query }, { json: (b) => { corpo = b; } }, (e) => { erro = e; }); } finally { console.warn = aviso; }
    if (erro) throw erro;
    return JSON.parse(JSON.stringify(corpo));
}
const periodo = { start: '2026-03-01T00:00:00Z', end: '2026-03-31T23:59:59Z' };
module.exports = { chamar, periodo, controller };

test('movimentação soma saídas, fração, devolução, consumo direto, reposição e ajuste', async () => {
    const r = await chamar(controller.stockMovement, periodo);
    assert.strictEqual(r.totals.exitQuantity, 5.5);      // 2 pacotes + 250 folhas + 3 de consumo direto
    assert.strictEqual(r.totals.exitValue, 110);
    assert.strictEqual(r.totals.exitOrders, 1);
    assert.strictEqual(r.totals.exitDirect, 1);
    assert.strictEqual(r.totals.returnQuantity, 1);
    assert.strictEqual(r.totals.entryQuantity, 20);      // consumo direto não repõe estoque
    assert.strictEqual(r.totals.adjustmentQuantity, -1);
    assert.strictEqual(r.topExits[0].totalQuantity, 4.5);
});

test('ajustes de inventário saem valorizados pelo custo médio', async () => {
    const r = await chamar(controller.adjustments, periodo);
    assert.deepStrictEqual(r.map((l) => [l.quantity, l.unitCost, l.totalValue]), [[-1, 20, -20]]);
});

test('período inválido é recusado', async () => {
    await assert.rejects(chamar(controller.stockMovement, { start: 'x', end: 'y' }), /Período inválido/);
});
