/** Peças comuns dos relatórios: período, fuso, arredondamento e custo médio. */
const ProductEntry = require('../../models/ProductEntry');
const Product = require('../../models/Product');

const TZ = process.env.REPORT_TIMEZONE || 'America/Recife';

const parseRange = (req) => {
    const start = new Date(req.query.start);
    const end = new Date(req.query.end);
    if (isNaN(start) || isNaN(end) || start > end) {
        const err = new Error('Período inválido. Informe start e end (ISO) com start <= end.');
        err.statusCode = 400;
        throw err;
    }
    return { start, end };
};

/**
 * Custo médio ponderado de todas as entradas até `end` (por produto).
 * Usa agregação; se o servidor MongoDB não suportar algum operador, calcula em JavaScript.
 */
const averageCostMap = async (end) => {
    try {
        const rows = await ProductEntry.aggregate([
            { $match: { issueDate: { $lte: end } } },
            { $unwind: '$items' },
            { $lookup: { from: 'products', localField: 'items.productId', foreignField: '_id', as: 'p',
                pipeline: [{ $project: { unitsPerPack: 1, fractionUnit: 1 } }] } },
            { $unwind: { path: '$p', preserveNullAndEmptyArrays: true } },
            // Converte a compra fracionada para a unidade de estoque antes de somar
            { $addFields: { packQty: { $cond: [
                { $and: [{ $eq: ['$items.unitType', 'fraction'] }, { $gt: [{ $ifNull: ['$p.unitsPerPack', 1] }, 1] }] },
                { $divide: ['$items.quantity', { $ifNull: ['$p.unitsPerPack', 1] }] },
                '$items.quantity',
            ] } } },
            { $group: {
                _id: '$items.productId',
                invested: { $sum: { $multiply: ['$packQty', '$items.price'] } },
                qty: { $sum: '$packQty' },
            } },
        ]);
        return new Map(rows.map((r) => [String(r._id), r.qty > 0 ? r.invested / r.qty : 0]));
    } catch (error) {
        const entradas = await ProductEntry.find({ issueDate: { $lte: end } }).select('items').lean();
        const prods = await Product.find({}).select('unitsPerPack fractionUnit').lean();
        const tamanho = new Map(prods.map((p) => [String(p._id), p.fractionUnit && p.unitsPerPack > 1 ? p.unitsPerPack : 1]));
        const acc = new Map();
        for (const e of entradas) for (const i of e.items || []) {
            const k = String(i.productId);
            const packQty = i.unitType === 'fraction' ? (i.quantity || 0) / (tamanho.get(k) || 1) : (i.quantity || 0);
            const a = acc.get(k) || { invested: 0, qty: 0 };
            a.invested += packQty * (i.price || 0);
            a.qty += packQty;
            acc.set(k, a);
        }
        return new Map([...acc].map(([k, a]) => [k, a.qty > 0 ? a.invested / a.qty : 0]));
    }
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

module.exports = { TZ, parseRange, averageCostMap, round2 };
