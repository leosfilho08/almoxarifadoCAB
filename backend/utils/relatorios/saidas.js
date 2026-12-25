/** Saídas, reposições e devoluções calculadas em JavaScript, mais o consumo direto. */
const Order = require('../../models/Order');
const ProductEntry = require('../../models/ProductEntry');
const Product = require('../../models/Product');
const { TZ } = require('./base');

/**
 * Cálculo alternativo em JavaScript (mesmo resultado das agregações).
 * Usado automaticamente quando o servidor MongoDB não suporta algum operador
 * (ex.: MongoDB anterior à 5.0 ou bancos compatíveis como FerretDB).
 */
const computeInNode = async (start, end, filtros = {}) => {
    const Sector = require('../../models/Sector');
    const User = require('../../models/User');
    const Supplier = require('../../models/Supplier');
    const [orders, entriesInRange, entriesUpToEnd, products, sectors, users, suppliers] = await Promise.all([
        Order.find({ status: 'Autorizado', isActive: { $ne: false },
            $nor: [{ stockMode: 'reserva', stockReleasedAt: { $exists: false } }],   // reservado e não retirado ainda não é saída
            $or: [{ stockReleasedAt: { $gte: start, $lte: end } }, { stockReleasedAt: null, authorizedAt: { $gte: start, $lte: end } }, { stockReleasedAt: null, authorizedAt: null, createdAt: { $gte: start, $lte: end } }] }).lean(),
        ProductEntry.find({ issueDate: { $gte: start, $lte: end } }).lean(),
        ProductEntry.find({ issueDate: { $lte: end } }).select('items').lean(),
        Product.find({}).select('name unit price quantity fractionUnit unitsPerPack looseQuantity category').lean(),
        Sector.find({}).select('name').lean(),
        User.find({}).select('name').lean(),
        Supplier.find({}).select('name').lean(),
    ]);
    // Filtros opcionais: setor (saídas e devoluções), categoria (tudo) e fornecedor (reposições)
    const daCategoria = (pid) => !filtros.categoryId || String(products.find((p) => String(p._id) === String(pid))?.category || '') === filtros.categoryId;
    if (filtros.sectorId) for (let k = orders.length - 1; k >= 0; k--) if (String(orders[k].sectorId) !== filtros.sectorId) orders.splice(k, 1);
    if (filtros.categoryId) {
        for (const o of orders) { o.items = (o.items || []).filter((i) => daCategoria(i.productId)); for (const r of o.returns || []) r.items = (r.items || []).filter((i) => daCategoria(i.productId)); }
        for (const e of entriesInRange) e.items = (e.items || []).filter((i) => daCategoria(i.productId));
    }
    if (filtros.supplierId) for (let k = entriesInRange.length - 1; k >= 0; k--) if (String(entriesInRange[k].supplierId) !== filtros.supplierId) entriesInRange.splice(k, 1);
    const P = new Map(products.map((p) => [String(p._id), p]));
    const S = new Map(sectors.map((x) => [String(x._id), x.name]));
    const U = new Map(users.map((x) => [String(x._id), x.name]));
    const F = new Map(suppliers.map((x) => [String(x._id), x.name]));

    const cost = new Map();
    const tamanhoPack = (k) => { const p = P.get(k); return p && p.fractionUnit && p.unitsPerPack > 1 ? p.unitsPerPack : 1; };
    for (const e of entriesUpToEnd) for (const i of e.items) {
        const k = String(i.productId); const c = cost.get(k) || { v: 0, q: 0 };
        const packQty = i.unitType === 'fraction' ? i.quantity / tamanhoPack(k) : i.quantity;   // 339 g → 0,339 kg
        c.v += packQty * i.price; c.q += packQty; cost.set(k, c);
    }
    const avgCost = new Map([...cost].map(([k, c]) => [k, c.q ? c.v / c.q : 0]));

    const exits = [];
    for (const o of orders) {
        const date = o.stockReleasedAt || o.authorizedAt || o.createdAt;
        for (const i of o.items) {
            const p = P.get(String(i.productId)) || {};
            exits.push({
                orderId: o._id, orderNumber: o.number || null, date, productId: i.productId, productName: p.name || 'Produto removido', unit: p.unit || 'un',
                currentStock: p.quantity || 0, lastPrice: p.price || 0, quantity: i.quantity, unitType: i.unitType || 'pack',
                fractionUnit: p.fractionUnit || '', unitsPerPack: p.unitsPerPack || 1, looseQuantity: p.looseQuantity || 0,
                sectorId: o.sectorId, sectorName: S.get(String(o.sectorId)) || 'Setor removido', requesterName: U.get(String(o.createdBy)) || '-',
            });
        }
    }
    exits.sort((a, b) => new Date(a.date) - new Date(b.date));

    const rep = new Map();
    const dailyE = new Map();
    const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    for (const e of entriesInRange) for (const i of e.items) {
        if (i.destino === 'consumo') continue;   // compra para uso e consumo não repõe estoque
        const k = String(i.productId); const p = P.get(k) || {};
        const r = rep.get(k) || { productId: i.productId, productName: p.name || 'Produto removido', unit: p.unit || 'un', currentStock: p.quantity || 0,
            totalQuantity: 0, totalValue: 0, entries: new Set(), suppliers: new Set(), invoices: new Set(), lastEntry: e.issueDate, minPrice: i.price, maxPrice: i.price };
        const packQty = i.unitType === 'fraction' ? i.quantity / tamanhoPack(k) : i.quantity;   // compra fracionada → unidade de estoque
        r.totalQuantity += packQty; r.totalValue += packQty * i.price; r.entries.add(String(e._id));
        r.suppliers.add(F.get(String(e.supplierId)) || 'N/D'); r.invoices.add(e.invoiceNumber);
        if (e.issueDate > r.lastEntry) r.lastEntry = e.issueDate;
        r.minPrice = Math.min(r.minPrice, i.price); r.maxPrice = Math.max(r.maxPrice, i.price);
        rep.set(k, r);
        const dk = dayKey(new Date(e.issueDate)); dailyE.set(dk, (dailyE.get(dk) || 0) + packQty);
    }
    const replenished = [...rep.values()].map((r) => ({ ...r, replenishments: r.entries.size, suppliers: [...r.suppliers], invoices: [...r.invoices], entries: undefined }))
        .sort((a, b) => b.totalQuantity - a.totalQuantity || b.replenishments - a.replenishments);
    const dailyEntries = [...dailyE].map(([_id, qty]) => ({ _id, qty }));

    let withReturns = await Order.find({ status: 'Autorizado', 'returns.returnedAt': { $gte: start, $lte: end } }).lean();
    if (filtros.sectorId) withReturns = withReturns.filter((o) => String(o.sectorId) === filtros.sectorId);
    if (filtros.categoryId) for (const o of withReturns) for (const r of o.returns || []) r.items = (r.items || []).filter((i) => daCategoria(i.productId));
    const returnsRaw = [];
    for (const o of withReturns) for (const r of o.returns || []) {
        if (!(r.returnedAt >= start && r.returnedAt <= end)) continue;
        for (const i of r.items) {
            const p = P.get(String(i.productId)) || {};
            returnsRaw.push({ orderId: o._id, orderNumber: o.number || null, date: r.returnedAt, productId: i.productId, productName: p.name || 'Produto removido', unit: p.unit || 'un',
                currentStock: p.quantity || 0, lastPrice: p.price || 0, quantity: i.quantity, unitType: i.unitType || 'pack',
                fractionUnit: p.fractionUnit || '', unitsPerPack: p.unitsPerPack || 1, looseQuantity: p.looseQuantity || 0,
                sectorId: o.sectorId, sectorName: S.get(String(o.sectorId)) || 'Setor removido', requesterName: 'Devolução', reason: r.reason || '' });
        }
    }
    return { exits, replenished, dailyEntries, avgCost, returnsRaw };
};

/**
 * Consumo direto (compra para uso e consumo): entra e sai no mesmo ato, então não mexe no saldo,
 * mas É consumo do setor — entra nas saídas do relatório, com a NF como documento.
 * Mesma data de saída do Kardex: a do consumo informada (nunca antes da emissão da nota).
 */
const consumoDiretoComoSaidas = async (start, end, filtros = {}) => {
    const Sector = require('../../models/Sector');
    const Supplier = require('../../models/Supplier');
    const notas = await ProductEntry.find({ 'items.destino': 'consumo' }).select('items issueDate invoiceNumber supplierId consumo compraRapida').lean();
    if (!notas.length) return [];
    const [products, sectors, suppliers] = await Promise.all([
        Product.find({}).select('name unit price quantity fractionUnit unitsPerPack looseQuantity category').lean(),
        Sector.find({}).select('name').lean(), Supplier.find({}).select('name').lean(),
    ]);
    const P = new Map(products.map((p) => [String(p._id), p]));
    const S = new Map(sectors.map((x) => [String(x._id), x.name]));
    const linhas = [];
    for (const e of notas) {
        if (filtros.supplierId && String(e.supplierId) !== filtros.supplierId) continue;
        const sectorId = e.consumo?.sectorId ? String(e.consumo.sectorId) : null;
        if (filtros.sectorId && sectorId !== filtros.sectorId) continue;
        const data = new Date(Math.max(new Date(e.consumo?.data || e.issueDate).getTime(), new Date(e.issueDate).getTime()));
        if (!(data >= start && data <= end)) continue;
        for (const i of e.items || []) {
            if (i.destino !== 'consumo') continue;
            const p = P.get(String(i.productId)); if (!p) continue;
            if (filtros.categoryId && String(p.category || '') !== filtros.categoryId) continue;
            linhas.push({
                orderId: `NF-${e._id}`, date: data, productId: i.productId, productName: p.name, unit: p.unit || 'un',
                currentStock: p.quantity || 0, lastPrice: p.price || 0, quantity: i.quantity, unitType: i.unitType || 'pack',
                fractionUnit: p.fractionUnit || '', unitsPerPack: p.unitsPerPack || 1, looseQuantity: p.looseQuantity || 0,
                sectorId, sectorName: (sectorId && S.get(sectorId)) || 'Setor removido', requesterName: e.consumo?.responsavel || '-',
                kind: 'consumo', documento: require('../compraRapida').rotuloDocumento(e),
            });
        }
    }
    return linhas;
};

module.exports = { computeInNode, consumoDiretoComoSaidas };
