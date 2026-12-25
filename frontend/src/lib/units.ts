import type { Product, UnitType } from '../types';

/** Regras de retirada fracionada no frontend (espelham backend/utils/stock.js). */
export const isFractionable = (p?: Partial<Product> | null) => !!(p && p.fractionUnit && (p.unitsPerPack || 1) > 1);
export const perPack = (p?: Partial<Product> | null) => (isFractionable(p) ? Number(p!.unitsPerPack) : 1);

/** Unidades reservadas para pedidos autorizados ainda não retirados. */
export const reservedUnits = (p: Product) => Math.max(0, (p as any).reservedUnits || 0);

/**
 * Disponível para pedir, na unidade escolhida = físico − reservado.
 * (O reservado continua na prateleira, mas já tem dono.)
 */
export const available = (p: Product, unitType: UnitType = 'pack') => {
    const total = Math.max(0, p.quantity * perPack(p) + (isFractionable(p) ? p.looseQuantity || 0 : 0) - reservedUnits(p));
    return unitType === 'fraction' && isFractionable(p) ? total : Math.floor(total / perPack(p));
};

/** Pedido já saiu do estoque? (pedidos com reserva só saem na entrega) */
export const saiuDoEstoque = (o: { status?: string; stockMode?: string; stockReleasedAt?: any }) =>
    o.status === 'Autorizado' && !(o.stockMode === 'reserva' && !o.stockReleasedAt);

/** Data em que o pedido saiu do estoque (entrega; pedidos antigos: autorização). */
export const dataDaSaida = (o: { stockReleasedAt?: any; authorizedAt?: any; createdAt?: any }) =>
    new Date(o.stockReleasedAt || o.authorizedAt || o.createdAt);

/** Estoque equivalente em unidades inteiras (ex.: 9 pacotes + 45 folhas = 9,9 pacotes). */
export const stockEquivalent = (p: Product) => p.quantity + (isFractionable(p) ? (p.looseQuantity || 0) / perPack(p) : 0);

export const unitLabel = (p: Partial<Product> | undefined | null, unitType: UnitType = 'pack') =>
    (unitType === 'fraction' && isFractionable(p) ? p!.fractionUnit : p?.unit) || 'un.';

/**
 * Plural do nome da unidade cadastrado pelo usuário ("Caixa" → "Caixas", "Galão" → "Galões").
 * Siglas e abreviações ("UND", "Kg", "un.", "CX") ficam como estão. Só a primeira palavra muda ("Pacote c/ 50" → "Pacotes c/ 50").
 */
export const pluralizeUnit = (unit: string) => {
    const [first, ...rest] = (unit || '').split(' ');
    if (!first || first.length <= 2 || !/[aeiouáéíóúâêôãõ]/i.test(first) || /[.\d/]/.test(first) || first === first.toUpperCase()) return unit;
    const lower = first.toLowerCase();
    let pl = first;
    if (/[sx]$/.test(lower)) pl = first;
    else if (lower.endsWith('ão')) pl = `${first.slice(0, -2)}ões`;
    else if (lower.endsWith('al') && lower.length > 3) pl = `${first.slice(0, -1)}is`;
    else if (lower.endsWith('ol')) pl = `${first.slice(0, -2)}óis`;
    else if (lower.endsWith('il')) pl = `${first.slice(0, -1)}s`;
    else if (lower.endsWith('m')) pl = `${first.slice(0, -1)}ns`;
    else if (/[rz]$/.test(lower)) pl = `${first}es`;
    else if (/[aeiouáéíóúâêôtk]$/.test(lower)) pl = `${first}s`;
    return [pl, ...rest].join(' ');
};

/** Nome da unidade concordando com a quantidade: 1 Caixa, 1,5 Caixa, 2 Caixas, 0 Caixas. */
export const unitFor = (quantity: number, unit?: string | null) => {
    const u = unit || 'un.';
    return quantity >= 2 || quantity === 0 ? pluralizeUnit(u) : u;
};

/** "12 Pacotes" */
export const qtyUnit = (quantity: number, unit?: string | null) => `${(Number(quantity) || 0).toLocaleString('pt-BR')} ${unitFor(quantity, unit)}`;

/** "9 Pacotes + 45 Folhas" */
export const describeStock = (p: Product) => {
    const base = qtyUnit(p.quantity, p.unit);
    return isFractionable(p) && p.looseQuantity ? `${base} + ${qtyUnit(p.looseQuantity, p.fractionUnit)}` : base;
};

/** Texto de um item de pedido: "5 Folhas" (retirada parcial) ou "2 Pacotes" */
export const describeItem = (p: Partial<Product> | undefined | null, quantity: number, unitType: UnitType = 'pack') =>
    unitType === 'fraction' && isFractionable(p)
        ? qtyUnit(quantity, p!.fractionUnit)
        : qtyUnit(quantity, p?.unit);

/** Quantidade do item convertida para a unidade de estoque (para custo e relatórios). */
export const toPackQty = (p: Partial<Product> | undefined | null, quantity: number, unitType: UnitType = 'pack') =>
    unitType === 'fraction' ? quantity / perPack(p) : quantity;

/** Custo unitário da fração (ex.: pacote R$ 25,00 / 50 = R$ 0,50 por folha). */
export const unitPrice = (p: Partial<Product> | undefined | null, unitType: UnitType = 'pack') =>
    (p?.price || 0) / (unitType === 'fraction' ? perPack(p) : 1);
