import type { Product, UnitType } from '../types';

/** Regras de retirada fracionada no frontend (espelham backend/utils/stock.js). */
export const isFractionable = (p?: Partial<Product> | null) => !!(p && p.fractionUnit && (p.unitsPerPack || 1) > 1);
export const perPack = (p?: Partial<Product> | null) => (isFractionable(p) ? Number(p!.unitsPerPack) : 1);

/** Total disponível expresso na unidade escolhida. */
export const available = (p: Product, unitType: UnitType = 'pack') =>
    unitType === 'fraction' && isFractionable(p)
        ? p.quantity * perPack(p) + (p.looseQuantity || 0)
        : p.quantity;

/** Estoque equivalente em unidades inteiras (ex.: 9 pacotes + 45 folhas = 9,9 pacotes). */
export const stockEquivalent = (p: Product) => p.quantity + (isFractionable(p) ? (p.looseQuantity || 0) / perPack(p) : 0);

export const unitLabel = (p: Partial<Product> | undefined | null, unitType: UnitType = 'pack') =>
    (unitType === 'fraction' && isFractionable(p) ? p!.fractionUnit : p?.unit) || 'un.';

/** "9 Pacote + 45 Folha" */
export const describeStock = (p: Product) => {
    const base = `${p.quantity.toLocaleString('pt-BR')} ${p.unit || 'un.'}`;
    return isFractionable(p) && p.looseQuantity ? `${base} + ${p.looseQuantity} ${p.fractionUnit}` : base;
};

/** Texto de um item de pedido: "5 Folha (de Pacote c/ 50)" */
export const describeItem = (p: Partial<Product> | undefined | null, quantity: number, unitType: UnitType = 'pack') =>
    unitType === 'fraction' && isFractionable(p)
        ? `${quantity} ${p!.fractionUnit}`
        : `${quantity} ${p?.unit || 'un.'}`;

/** Quantidade do item convertida para a unidade de estoque (para custo e relatórios). */
export const toPackQty = (p: Partial<Product> | undefined | null, quantity: number, unitType: UnitType = 'pack') =>
    unitType === 'fraction' ? quantity / perPack(p) : quantity;

/** Custo unitário da fração (ex.: pacote R$ 25,00 / 50 = R$ 0,50 por folha). */
export const unitPrice = (p: Partial<Product> | undefined | null, unitType: UnitType = 'pack') =>
    (p?.price || 0) / (unitType === 'fraction' ? perPack(p) : 1);
