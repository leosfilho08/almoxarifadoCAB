/** Leitura dos lotes abertos já com o saldo calculado a partir do estoque atual. */
const ProductLot = require('../models/ProductLot');
const Product = require('../models/Product');
const { distribuir } = require('./validade');
const { perPack, totalUnits } = require('./stock');

const lotesAbertos = async () => {
    const lotes = await ProductLot.find({ closedAt: null }).lean();
    if (!lotes.length) return [];
    const produtos = await Product.find({ _id: { $in: lotes.map((l) => l.productId) }, isActive: { $ne: false } })
        .select('name unit quantity looseQuantity fractionUnit unitsPerPack').lean();
    const porId = new Map(produtos.map((p) => [String(p._id), p]));
    const estoque = new Map(produtos.map((p) => [String(p._id), totalUnits(p) / perPack(p)]));
    return distribuir(lotes.filter((l) => porId.has(String(l.productId))), estoque)
        .map((l) => ({ ...l, productName: porId.get(String(l.productId)).name, unit: porId.get(String(l.productId)).unit }));
};

module.exports = { lotesAbertos };
