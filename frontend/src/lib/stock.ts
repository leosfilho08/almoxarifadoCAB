import type { Product } from '../types';
import { stockEquivalent } from './units';

export type StockStatus = 'out' | 'low' | 'ok';

/** Estoque mínimo efetivo: o do produto ou, se não definido, o limite padrão das configurações. */
export const minStockOf = (p: Product, defaultMin: number) =>
    p.minStock !== undefined && p.minStock !== null ? Number(p.minStock) : defaultMin;

/**
 * Situação do estoque (embalagens fechadas + unidades avulsas):
 * sem estoque (zerado) · baixo (igual ou abaixo do mínimo) · ok.
 * Única regra usada no Início, em Produtos e nos alertas — os números sempre batem.
 */
export const stockStatus = (p: Product, defaultMin: number): StockStatus => {
    const eq = stockEquivalent(p);
    if (eq <= 0) return 'out';
    const min = minStockOf(p, defaultMin);
    return min > 0 && eq <= min ? 'low' : 'ok';
};
