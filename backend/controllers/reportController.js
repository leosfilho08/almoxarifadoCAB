const Order = require('../models/Order');
const ProductEntry = require('../models/ProductEntry');
const Product = require('../models/Product');
const { TZ, parseRange, averageCostMap, round2 } = require('../utils/relatorios/base');
const { computeInNode, consumoDiretoComoSaidas } = require('../utils/relatorios/saidas');
const { inventoryAdjustments } = require('../utils/relatorios/ajustes');

/**
 * GET /reports/adjustments?start=&end= — ajustes de inventário do período
 * (usado pelo Kardex e pelo inventário contábil).
 */
exports.adjustments = async (req, res, next) => {
    try {
        const { start, end } = parseRange(req);
        const linhas = await inventoryAdjustments(start, end);
        const avgCost = await averageCostMap(end);
        res.json(linhas.map((l) => {
            const custo = avgCost.get(l.productId) || l.price || 0;
            return { ...l, unitCost: round2(custo), totalValue: round2(custo * l.quantity) };
        }));
    } catch (error) { next(error); }
};

/**
 * GET /reports/stock-movement?start=...&end=...
 * Retorna, em uma única chamada (agregações no MongoDB):
 *  - exits:          lista detalhada de saídas (itens de pedidos autorizados) no período
 *  - topExits:       ranking dos produtos com mais saída
 *  - topReplenished: ranking dos produtos que mais sofreram reposição (entradas/NF)
 *  - daily:          série diária de saídas e entradas (para o gráfico)
 *  - totals:         totalizadores
 */
exports.stockMovement = async (req, res, next) => {
    try {
        const { start, end } = parseRange(req);
        const oid = (v) => (/^[a-f0-9]{24}$/i.test(String(v || '')) ? String(v) : undefined);
        const filtros = { sectorId: oid(req.query.sector), categoryId: oid(req.query.category), supplierId: oid(req.query.supplier) };
        const temFiltro = !!(filtros.sectorId || filtros.categoryId || filtros.supplierId);

        const exitPipeline = [
            { $match: { status: 'Autorizado', isActive: { $ne: false } } },
            // Saída = quando saiu do estoque (entrega). Pedidos antigos: data da autorização.
            { $match: { $nor: [{ stockMode: 'reserva', stockReleasedAt: { $exists: false } }] } },
            { $addFields: { exitDate: { $ifNull: ['$stockReleasedAt', { $ifNull: ['$authorizedAt', '$createdAt'] }] } } },
            { $match: { exitDate: { $gte: start, $lte: end } } },
            { $unwind: '$items' },
            { $lookup: { from: 'products', localField: 'items.productId', foreignField: '_id', as: 'product',
                pipeline: [{ $project: { name: 1, unit: 1, price: 1, quantity: 1, category: 1, fractionUnit: 1, unitsPerPack: 1, looseQuantity: 1 } }] } },
            { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
            { $lookup: { from: 'sectors', localField: 'sectorId', foreignField: '_id', as: 'sector', pipeline: [{ $project: { name: 1 } }] } },
            { $unwind: { path: '$sector', preserveNullAndEmptyArrays: true } },
            { $lookup: { from: 'users', localField: 'createdBy', foreignField: '_id', as: 'requester', pipeline: [{ $project: { name: 1 } }] } },
            { $unwind: { path: '$requester', preserveNullAndEmptyArrays: true } },
            { $project: {
                _id: 0,
                orderId: '$_id',
                orderNumber: { $ifNull: ['$number', null] },
                date: '$exitDate',
                productId: '$items.productId',
                productName: { $ifNull: ['$product.name', 'Produto removido'] },
                unit: { $ifNull: ['$product.unit', 'un'] },
                currentStock: { $ifNull: ['$product.quantity', 0] },
                lastPrice: { $ifNull: ['$product.price', 0] },
                quantity: '$items.quantity',
                unitType: { $ifNull: ['$items.unitType', 'pack'] },
                fractionUnit: { $ifNull: ['$product.fractionUnit', ''] },
                unitsPerPack: { $ifNull: ['$product.unitsPerPack', 1] },
                looseQuantity: { $ifNull: ['$product.looseQuantity', 0] },
                sectorId: '$sectorId',
                sectorName: { $ifNull: ['$sector.name', 'Setor removido'] },
                requesterName: { $ifNull: ['$requester.name', '-'] },
            } },
            { $sort: { date: 1 } },
        ];

        const entryPipeline = [
            { $match: { issueDate: { $gte: start, $lte: end } } },
            { $unwind: '$items' },
            { $match: { 'items.destino': { $ne: 'consumo' } } },   // compra para uso e consumo não repõe estoque
            { $lookup: { from: 'products', localField: 'items.productId', foreignField: '_id', as: 'product',
                pipeline: [{ $project: { name: 1, unit: 1, quantity: 1, unitsPerPack: 1, fractionUnit: 1 } }] } },
            { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
            { $lookup: { from: 'suppliers', localField: 'supplierId', foreignField: '_id', as: 'supplier', pipeline: [{ $project: { name: 1 } }] } },
            { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } },
            { $addFields: { packQty: { $cond: [
                { $and: [{ $eq: ['$items.unitType', 'fraction'] }, { $gt: [{ $ifNull: ['$product.unitsPerPack', 1] }, 1] }] },
                { $divide: ['$items.quantity', { $ifNull: ['$product.unitsPerPack', 1] }] },
                '$items.quantity',
            ] } } },
            { $group: {
                _id: '$items.productId',
                productName: { $first: { $ifNull: ['$product.name', 'Produto removido'] } },
                unit: { $first: { $ifNull: ['$product.unit', 'un'] } },
                currentStock: { $first: { $ifNull: ['$product.quantity', 0] } },
                totalQuantity: { $sum: '$packQty' },
                totalValue: { $sum: { $multiply: ['$packQty', '$items.price'] } },
                entries: { $addToSet: '$_id' },
                suppliers: { $addToSet: { $ifNull: ['$supplier.name', 'N/D'] } },
                invoices: { $addToSet: '$invoiceNumber' },
                lastEntry: { $max: '$issueDate' },
                minPrice: { $min: '$items.price' },
                maxPrice: { $max: '$items.price' },
            } },
            { $project: {
                _id: 0,
                productId: '$_id',
                productName: 1, unit: 1, currentStock: 1, totalQuantity: 1, totalValue: 1,
                replenishments: { $size: '$entries' },
                suppliers: 1, invoices: 1, lastEntry: 1, minPrice: 1, maxPrice: 1,
            } },
            { $sort: { totalQuantity: -1, replenishments: -1 } },
        ];

        const returnsPipeline = [
            { $match: { status: 'Autorizado', 'returns.returnedAt': { $gte: start, $lte: end } } },
            { $unwind: '$returns' },
            { $match: { 'returns.returnedAt': { $gte: start, $lte: end } } },
            { $unwind: '$returns.items' },
            { $lookup: { from: 'products', localField: 'returns.items.productId', foreignField: '_id', as: 'product',
                pipeline: [{ $project: { name: 1, unit: 1, price: 1, quantity: 1, fractionUnit: 1, unitsPerPack: 1, looseQuantity: 1 } }] } },
            { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
            { $lookup: { from: 'sectors', localField: 'sectorId', foreignField: '_id', as: 'sector', pipeline: [{ $project: { name: 1 } }] } },
            { $unwind: { path: '$sector', preserveNullAndEmptyArrays: true } },
            { $project: {
                _id: 0, orderId: '$_id', orderNumber: { $ifNull: ['$number', null] }, date: '$returns.returnedAt', productId: '$returns.items.productId',
                productName: { $ifNull: ['$product.name', 'Produto removido'] }, unit: { $ifNull: ['$product.unit', 'un'] },
                currentStock: { $ifNull: ['$product.quantity', 0] }, lastPrice: { $ifNull: ['$product.price', 0] },
                quantity: '$returns.items.quantity', unitType: { $ifNull: ['$returns.items.unitType', 'pack'] },
                fractionUnit: { $ifNull: ['$product.fractionUnit', ''] }, unitsPerPack: { $ifNull: ['$product.unitsPerPack', 1] },
                looseQuantity: { $ifNull: ['$product.looseQuantity', 0] },
                sectorId: '$sectorId', sectorName: { $ifNull: ['$sector.name', 'Setor removido'] }, requesterName: 'Devolução',
                reason: { $ifNull: ['$returns.reason', ''] },
            } },
        ];

        const dailyEntriesPipeline = [
            { $match: { issueDate: { $gte: start, $lte: end } } },
            { $unwind: '$items' },
            { $match: { 'items.destino': { $ne: 'consumo' } } },
            { $lookup: { from: 'products', localField: 'items.productId', foreignField: '_id', as: 'p', pipeline: [{ $project: { unitsPerPack: 1, fractionUnit: 1 } }] } },
            { $unwind: { path: '$p', preserveNullAndEmptyArrays: true } },
            { $addFields: { packQty: { $cond: [
                { $and: [{ $eq: ['$items.unitType', 'fraction'] }, { $gt: [{ $ifNull: ['$p.unitsPerPack', 1] }, 1] }] },
                { $divide: ['$items.quantity', { $ifNull: ['$p.unitsPerPack', 1] }] },
                '$items.quantity',
            ] } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$issueDate', timezone: TZ } }, qty: { $sum: '$packQty' } } },
        ];

        let exits, replenished, dailyEntries, avgCost, returnsRaw;
        try {
            if (temFiltro) throw Object.assign(new Error('filtro'), { filtro: true });   // com filtro: cálculo em Node, que aceita filtros
            [exits, replenished, dailyEntries, avgCost, returnsRaw] = await Promise.all([
                Order.aggregate(exitPipeline).allowDiskUse(true),
                ProductEntry.aggregate(entryPipeline).allowDiskUse(true),
                ProductEntry.aggregate(dailyEntriesPipeline),
                averageCostMap(end),
                Order.aggregate(returnsPipeline).allowDiskUse(true),
            ]);
        } catch (aggError) {
            if (!aggError.filtro) console.warn(`Relatório: agregação não suportada por este MongoDB (${aggError.message}). Usando cálculo alternativo.`);
            ({ exits, replenished, dailyEntries, avgCost, returnsRaw } = await computeInNode(start, end, filtros));
        }

        // Consumo direto (uso e consumo) conta como saída do setor
        exits = exits.concat(await consumoDiretoComoSaidas(start, end, filtros)).sort((a, b) => new Date(a.date) - new Date(b.date));

        // Enriquecimento com custo (médio ponderado; na falta, último preço)
        const exitRows = exits.map((e) => {
            const cost = avgCost.get(String(e.productId)) || e.lastPrice || 0;
            const isFraction = e.unitType === 'fraction' && e.unitsPerPack > 1;
            // Quantidade convertida para a unidade de estoque (ex.: 5 folhas de pacote c/ 50 = 0,1 pacote)
            const packQuantity = isFraction ? e.quantity / e.unitsPerPack : e.quantity;
            return {
                ...e,
                unitLabel: isFraction ? e.fractionUnit : e.unit,
                packQuantity: Math.round(packQuantity * 1000) / 1000,
                orderId: String(e.orderId),
                productId: String(e.productId),
                sectorId: e.sectorId ? String(e.sectorId) : null,
                unitCost: round2(cost),
                totalValue: round2(cost * packQuantity),
            };
        });

        // Ajustes de inventário do período (contagens conciliadas)
        let ajustesBrutos = (filtros.sectorId || filtros.supplierId) ? [] : await inventoryAdjustments(start, end);
        if (filtros.categoryId && ajustesBrutos.length) {
            const daCat = new Set((await Product.find({ category: filtros.categoryId }).select('_id').lean()).map((p) => String(p._id)));
            ajustesBrutos = ajustesBrutos.filter((a) => daCat.has(a.productId));
        }
        const adjustmentRows = ajustesBrutos.map((a) => {
            const custo = avgCost.get(a.productId) || a.price || 0;
            return { ...a, unitCost: round2(custo), totalValue: round2(custo * a.quantity) };
        });

        // Devoluções (voltaram ao estoque): mesma conversão de unidades e custo das saídas
        const returnRows = (returnsRaw || []).map((e) => {
            const cost = avgCost.get(String(e.productId)) || e.lastPrice || 0;
            const isFraction = e.unitType === 'fraction' && e.unitsPerPack > 1;
            const packQuantity = isFraction ? e.quantity / e.unitsPerPack : e.quantity;
            return { ...e, movement: 'return', orderId: String(e.orderId), productId: String(e.productId), sectorId: e.sectorId ? String(e.sectorId) : null,
                unitLabel: isFraction ? e.fractionUnit : e.unit, packQuantity: Math.round(packQuantity * 1000) / 1000,
                unitCost: round2(cost), totalValue: round2(cost * packQuantity) };
        });

        // Ranking de saída
        const byProduct = new Map();
        for (const e of exitRows) {
            let agg = byProduct.get(e.productId);
            if (!agg) {
                agg = { productId: e.productId, productName: e.productName, unit: e.unit, currentStock: e.currentStock,
                    fractionUnit: e.fractionUnit, looseQuantity: e.looseQuantity, fractionQuantity: 0, wholeQuantity: 0,
                    totalQuantity: 0, totalValue: 0, orders: new Set(), sectors: new Map(), lastExit: e.date };
                byProduct.set(e.productId, agg);
            }
            agg.totalQuantity += e.packQuantity;          // em unidades de estoque (equivalente)
            if (e.unitType === 'fraction') agg.fractionQuantity += e.quantity; else agg.wholeQuantity += e.quantity;
            agg.totalValue += e.totalValue;
            agg.orders.add(e.orderId);
            agg.sectors.set(e.sectorName, (agg.sectors.get(e.sectorName) || 0) + e.quantity);
            if (e.date > agg.lastExit) agg.lastExit = e.date;
        }
        for (const r of returnRows) {
            const agg = byProduct.get(r.productId);
            if (!agg) continue; // devolução de saída de outro período: aparece só na lista de devoluções
            agg.returnedQuantity = (agg.returnedQuantity || 0) + r.packQuantity;
            agg.returnedValue = (agg.returnedValue || 0) + r.totalValue;
        }
        const topExits = Array.from(byProduct.values())
            .map((a) => {
                const sectors = Array.from(a.sectors, ([name, qty]) => ({ name, qty })).sort((x, y) => y.qty - x.qty);
                return {
                    productId: a.productId, productName: a.productName, unit: a.unit, currentStock: a.currentStock,
                    fractionUnit: a.fractionUnit, looseQuantity: a.looseQuantity,
                    wholeQuantity: a.wholeQuantity, fractionQuantity: a.fractionQuantity,
                    grossQuantity: Math.round(a.totalQuantity * 1000) / 1000,
                    returnedQuantity: Math.round((a.returnedQuantity || 0) * 1000) / 1000,
                    totalQuantity: Math.round((a.totalQuantity - (a.returnedQuantity || 0)) * 1000) / 1000, // saída líquida
                    totalValue: round2(a.totalValue - (a.returnedValue || 0)),
                    ordersCount: a.orders.size, sectorsCount: sectors.length,
                    topSector: sectors[0]?.name || '-', lastExit: a.lastExit,
                };
            })
            .sort((x, y) => y.totalQuantity - x.totalQuantity || y.ordersCount - x.ordersCount);

        const topReplenished = replenished.map((r) => ({
            ...r,
            productId: String(r.productId),
            totalValue: round2(r.totalValue),
            averagePrice: r.totalQuantity > 0 ? round2(r.totalValue / r.totalQuantity) : 0,
        }));

        // Série diária
        const dailyMap = new Map();
        const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
        for (const e of exitRows) {
            const k = dayKey(new Date(e.date));
            const cur = dailyMap.get(k) || { date: k, exits: 0, entries: 0 };
            cur.exits += e.packQuantity;
            dailyMap.set(k, cur);
        }
        for (const r of returnRows) {
            const k = dayKey(new Date(r.date));
            const cur = dailyMap.get(k) || { date: k, exits: 0, entries: 0 };
            cur.returns = (cur.returns || 0) + r.packQuantity;
            dailyMap.set(k, cur);
        }
        for (const d of dailyEntries) {
            const cur = dailyMap.get(d._id) || { date: d._id, exits: 0, entries: 0 };
            cur.entries += d.qty;
            dailyMap.set(d._id, cur);
        }
        const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

        res.json({
            period: { start, end },
            exits: exitRows,
            returns: returnRows,
            adjustments: adjustmentRows,
            topExits,
            topReplenished,
            daily,
            totals: {
                exitQuantity: Math.round(exitRows.reduce((s, e) => s + e.packQuantity, 0) * 1000) / 1000,
                exitValue: round2(exitRows.reduce((s, e) => s + e.totalValue, 0)),
                exitOrders: new Set(exitRows.filter((e) => e.kind !== 'consumo').map((e) => e.orderId)).size,
                exitDirect: new Set(exitRows.filter((e) => e.kind === 'consumo').map((e) => e.orderId)).size,   // notas de uso e consumo
                exitProducts: topExits.length,
                returnQuantity: Math.round(returnRows.reduce((s, r) => s + r.packQuantity, 0) * 1000) / 1000,
                returnValue: round2(returnRows.reduce((s, r) => s + r.totalValue, 0)),
                returnCount: returnRows.length,
                adjustmentCount: adjustmentRows.length,
                adjustmentQuantity: Math.round(adjustmentRows.reduce((s, a) => s + a.quantity, 0) * 1000) / 1000,
                adjustmentValue: round2(adjustmentRows.reduce((s, a) => s + a.totalValue, 0)),
                adjustmentLoss: round2(adjustmentRows.filter((a) => a.quantity < 0).reduce((s, a) => s + a.totalValue, 0)),
                entryQuantity: topReplenished.reduce((s, r) => s + r.totalQuantity, 0),
                entryValue: round2(topReplenished.reduce((s, r) => s + r.totalValue, 0)),
                entryProducts: topReplenished.length,
                entryDocuments: new Set(topReplenished.flatMap((r) => r.invoices)).size,
            },
        });
    } catch (error) {
        next(error);
    }
};

/** GET /reports/summary — números rápidos para o dashboard (evita cálculo no navegador). */
exports.summary = async (req, res, next) => {
    try {
        const threshold = Math.max(0, parseInt(req.query.lowStock, 10) || 20);
        const [pending, lowStock, products] = await Promise.all([
            Order.countDocuments({ status: 'Pendente', isActive: { $ne: false } }),
            Product.countDocuments({ isActive: { $ne: false }, quantity: { $lt: threshold } }),
            Product.countDocuments({ isActive: { $ne: false } }),
        ]);
        res.json({ pending, lowStock, products });
    } catch (error) {
        next(error);
    }
};
