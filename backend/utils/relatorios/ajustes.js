/** Ajustes de inventário do período. */
const StockCount = require('../../models/StockCount');

/**
 * Ajustes de inventário aplicados no período.
 * São movimentos próprios: nem saída de consumo, nem entrada de compra —
 * entram nos relatórios em linha separada para o saldo fechar.
 */
const inventoryAdjustments = async (start, end) => {
    const contagens = await StockCount.find({ status: 'Conciliado', closedAt: { $gte: start, $lte: end } })
        .populate({ path: 'items.productId', select: 'name unit price fractionUnit unitsPerPack' })
        .populate({ path: 'closedBy', select: 'name' })
        .lean();

    const linhas = [];
    for (const c of contagens) {
        for (const item of c.items || []) {
            if (!item.appliedAt) continue;
            const p = item.productId;
            if (!p) continue;
            const porEmbalagem = p.fractionUnit && p.unitsPerPack > 1 ? p.unitsPerPack : 1;
            const antes = (item.expectedQuantity || 0) * porEmbalagem + (item.expectedLoose || 0);
            const depois = (item.appliedQuantity || 0) * porEmbalagem + (item.appliedLoose || 0);
            if (antes === depois) continue;
            const diferenca = (depois - antes) / porEmbalagem;
            linhas.push({
                countId: String(c._id),
                countName: c.name,
                date: item.appliedAt || c.closedAt,
                productId: String(p._id),
                productName: p.name,
                unit: p.unit,
                expected: item.expectedQuantity,
                counted: item.appliedQuantity,
                quantity: Math.round(diferenca * 1000) / 1000,   // + sobra, − falta
                price: p.price || 0,
                closedByName: c.closedBy?.name || '',
            });
        }
    }
    return linhas.sort((a, b) => new Date(a.date) - new Date(b.date));
};

module.exports = { inventoryAdjustments };
