/**
 * Mantém os lotes de validade iguais ao que está na entrada: recria os lotes daquela entrada
 * a cada gravação (e apaga quando a entrada é excluída). Itens de uso e consumo não geram lote.
 * Falha aqui não derruba o lançamento da nota: vai para o log.
 */
const ProductLot = require('../models/ProductLot');
const Product = require('../models/Product');
const { perPack } = require('./stock');
const log = require('./logger');

const sincronizarValidades = async (req, entry) => {
    try {
        const itens = (entry.items || []).filter((i) => i.expiryDate && i.destino !== 'consumo');
        // lote já retirado do controle (descartado...) continua retirado quando a nota é editada
        const chave = (productId, data) => `${productId?._id || productId}|${new Date(data).toISOString().slice(0, 10)}`;
        const retirados = new Map((await ProductLot.find({ entryId: entry._id, closedAt: { $ne: null } }).lean())
            .map((l) => [chave(l.productId, l.expiryDate), { closedAt: l.closedAt, closedReason: l.closedReason }]));
        await ProductLot.deleteMany({ entryId: entry._id });
        if (!itens.length) return;
        const produtos = await Product.find({ _id: { $in: itens.map((i) => i.productId?._id || i.productId) } }).select('fractionUnit unitsPerPack').lean();
        const porId = new Map(produtos.map((p) => [String(p._id), p]));
        await ProductLot.insertMany(itens.map((i) => {
            const id = i.productId?._id || i.productId;
            const quantity = i.unitType === 'fraction' ? i.quantity / perPack(porId.get(String(id)) || {}) : i.quantity;
            return { productId: id, expiryDate: i.expiryDate, quantity, entryId: entry._id, createdBy: req.user?.id, createdByName: req.user?.name || '', ...retirados.get(chave(id, i.expiryDate)) };
        }));
    } catch (e) {
        log.error(`Validades da entrada ${entry._id} não gravadas: ${e.message}`);
    }
};

module.exports = { sincronizarValidades };
