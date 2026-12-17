import type { Product } from '../types';
import { perPack, isFractionable } from './units';

/** Prévia da mesclagem de dois cadastros: o estoque soma e as notas de ambos ficam no que permanece. */
export const previaMesclagem = (manter: Product, outro: Product, notasDe: (id: string) => Set<string>) => {
    const tam = perPack(manter);
    const mesmaUnidade = (manter.unit || '') === (outro.unit || '') && perPack(outro) === tam;
    const base = (p: Product) => (p.quantity || 0) * tam + (isFractionable(p) ? p.looseQuantity || 0 : 0);
    const total = base(manter) + (mesmaUnidade ? base(outro) : 0);
    const quantity = Math.floor(total / tam);
    const looseQuantity = isFractionable(manter) ? total - quantity * tam : 0;
    const notas = new Set([...notasDe(manter.id), ...notasDe(outro.id)]);
    return { mesmaUnidade, quantity, looseQuantity, notasFinal: notas.size };
};
