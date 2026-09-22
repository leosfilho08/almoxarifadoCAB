import type { Order, Product, UnitType } from '../types';
import { perPack, isFractionable } from './units';

/**
 * Saldo de devolução por produto de um pedido (espelha a regra do servidor).
 * Tudo em "unidades básicas": inteiro = quantidade × unidades por embalagem; fracionado = quantidade.
 */
export const toUnits = (quantity: number, unitType: UnitType | undefined, p?: Partial<Product> | null) =>
    unitType === 'fraction' ? quantity : quantity * perPack(p);

export interface ReturnLine { product: Product; delivered: number; returned: number; remaining: number; }

export const returnBalance = (order: Order): ReturnLine[] => {
    const map = new Map<string, ReturnLine>();
    for (const it of order.items) {
        const p = it.productId;
        if (!p) continue;
        const line = map.get(p.id) || { product: p, delivered: 0, returned: 0, remaining: 0 };
        line.delivered += toUnits(it.quantity, it.unitType, p);
        map.set(p.id, line);
    }
    for (const r of order.returns || []) {
        for (const it of r.items) {
            const id = (it.productId as any)?.id;
            const line = id && map.get(id);
            if (line) line.returned += toUnits(it.quantity, it.unitType, line.product);
        }
    }
    return Array.from(map.values()).map((l) => ({ ...l, remaining: Math.max(0, l.delivered - l.returned) }));
};

/** "1 Caixa + 20 Copo" a partir de unidades básicas. */
export const describeUnits = (units: number, p?: Partial<Product> | null) => {
    if (!p) return String(units);
    const size = perPack(p);
    if (size <= 1) return `${units} ${p.unit || 'un.'}`;
    const whole = Math.floor(units / size);
    const rest = units % size;
    return [whole ? `${whole} ${p.unit}` : '', rest ? `${rest} ${p.fractionUnit}` : ''].filter(Boolean).join(' + ') || `0 ${p.unit}`;
};

export const returnStatus = (order: Order): 'none' | 'partial' | 'total' => {
    if (!order.returns?.length) return 'none';
    const lines = returnBalance(order);
    return lines.every((l) => l.remaining === 0) ? 'total' : 'partial';
};

export { isFractionable };
