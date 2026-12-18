/**
 * Regras de estoque com RETIRADA FRACIONADA.
 *
 * Um produto pode ter:
 *   unit          = unidade de compra/estoque (ex.: "Pacote")
 *   fractionUnit  = unidade fracionada (ex.: "Folha")
 *   unitsPerPack  = quantas frações há em 1 unidade (ex.: 50)
 *   quantity      = unidades FECHADAS em estoque (ex.: 10 pacotes)
 *   looseQuantity = frações avulsas de embalagens já abertas (ex.: 45 folhas)
 *
 * Retirada fracionada: consome primeiro as avulsas; se não bastar, "abre" as embalagens necessárias.
 * Retirada inteira: consome apenas embalagens fechadas.
 */
const isFractionable = (p) => !!(p && p.fractionUnit && Number(p.unitsPerPack) > 1);
const perPack = (p) => (isFractionable(p) ? Number(p.unitsPerPack) : 1);
const totalUnits = (p) => (Number(p.quantity) || 0) * perPack(p) + (isFractionable(p) ? Number(p.looseQuantity) || 0 : 0);

/** Converte a quantidade de um item em "unidades de estoque" equivalentes (ex.: 5 folhas = 0,1 pacote). */
const packEquivalent = (item, p) => (item.unitType === 'fraction' ? item.quantity / perPack(p) : item.quantity);

/** Texto amigável do saldo: "10 Pacote(s) + 45 Folha(s)". */
const describeStock = (p) => {
    const base = `${p.quantity} ${p.unit || 'un'}`;
    return isFractionable(p) && p.looseQuantity ? `${base} + ${p.looseQuantity} ${p.fractionUnit}` : base;
};

/**
 * Simula a retirada de uma lista de itens sobre o estado do produto.
 * @returns {{ ok: true, quantity, looseQuantity } | { ok: false, reason }}
 */
const simulateWithdrawal = (product, items) => {
    let quantity = Number(product.quantity) || 0;
    let loose = isFractionable(product) ? Number(product.looseQuantity) || 0 : 0;
    const size = perPack(product);

    // Retiradas inteiras primeiro (usam embalagens fechadas), depois as fracionadas
    const ordered = [...items].sort((a, b) => Number(a.unitType === 'fraction') - Number(b.unitType === 'fraction'));
    for (const item of ordered) {
        const q = Number(item.quantity) || 0;
        if (item.unitType === 'fraction') {
            if (!isFractionable(product)) return { ok: false, reason: `${product.name} não permite retirada fracionada` };
            if (loose < q) {
                const packsToOpen = Math.ceil((q - loose) / size);
                if (packsToOpen > quantity) {
                    return { ok: false, reason: `${product.name}: solicitado ${q} ${product.fractionUnit}, disponível ${quantity * size + loose}` };
                }
                quantity -= packsToOpen;
                loose += packsToOpen * size;
            }
            loose -= q;
        } else {
            if (q > quantity) {
                const extra = loose ? ` (+ ${loose} ${product.fractionUnit} avulsas)` : '';
                return { ok: false, reason: `${product.name}: solicitado ${q} ${product.unit}, disponível ${quantity} fechada(s)${extra}` };
            }
            quantity -= q;
        }
    }
    return { ok: true, quantity, looseQuantity: loose };
};

/**
 * Junta avulsas em embalagens fechadas: 20 cubos soltos de um kit de 20 voltam a ser 1 kit fechado.
 * Sem isso, a devolução de uma embalagem inteira retirada "por fração" ficava só como avulsas e o estoque
 * de embalagens fechadas (o que aparece como disponível para retirada inteira) não subia.
 * O total de unidades não muda. Devolve null quando não há nada a juntar.
 */
const consolidarAvulsas = (p) => {
    if (!isFractionable(p)) return null;
    const size = perPack(p);
    const loose = Number(p.looseQuantity) || 0;
    if (loose < size) return null;
    const packs = Math.floor(loose / size);
    return { quantity: (Number(p.quantity) || 0) + packs, looseQuantity: loose - packs * size };
};

module.exports = { consolidarAvulsas, isFractionable, perPack, totalUnits, packEquivalent, describeStock, simulateWithdrawal };
