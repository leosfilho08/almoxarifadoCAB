const test = require('node:test');
const assert = require('node:assert');
const ProductLot = require('../models/ProductLot');
const Product = require('../models/Product');
const { sincronizarValidades } = require('../utils/validadeEntrada');

test('a entrada recria os seus lotes, converte fração e mantém retirado o que foi descartado', async () => {
    const original = [ProductLot.find, ProductLot.deleteMany, ProductLot.insertMany, Product.find];
    const inseridos = []; let apagou = 0;
    ProductLot.find = () => ({ lean: async () => [{ productId: 'p1', expiryDate: new Date('2027-01-10T00:00:00Z'), closedAt: new Date(), closedReason: 'descartado' }] });
    ProductLot.deleteMany = async () => { apagou++; };
    ProductLot.insertMany = async (l) => { inseridos.push(...l); };
    Product.find = () => ({ select: () => ({ lean: async () => [{ _id: 'p1' }, { _id: 'p2', fractionUnit: 'un', unitsPerPack: 50 }] }) });
    try {
        await sincronizarValidades({ user: { id: 'u' } }, { _id: 'e', items: [
            { productId: 'p1', quantity: 2, expiryDate: '2027-01-10' },
            { productId: 'p2', quantity: 100, unitType: 'fraction', expiryDate: '2027-05-01' },
            { productId: 'p1', quantity: 1 },
            { productId: 'p1', quantity: 1, destino: 'consumo', expiryDate: '2027-01-10' },
        ] });
    } finally { [ProductLot.find, ProductLot.deleteMany, ProductLot.insertMany, Product.find] = original; }
    assert.equal(apagou, 1);
    assert.equal(inseridos.length, 2);
    assert.equal(inseridos[0].closedReason, 'descartado');
    assert.equal(inseridos[1].quantity, 2);
    assert.equal(inseridos[1].closedAt, undefined);
});
