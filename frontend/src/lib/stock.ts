import type { Product } from '../types';
import { stockEquivalent, reservedUnits, perPack } from './units';

export type StockStatus = 'out' | 'low' | 'ok';

/** Ponto de reposição efetivo: o do produto ou, se não definido, o limite padrão das configurações. */
export const minStockOf = (p: Product, defaultMin: number) =>
    p.reorderPoint !== undefined && p.reorderPoint !== null ? Number(p.reorderPoint) : defaultMin;

/**
 * Situação do estoque (embalagens fechadas + unidades avulsas):
 * sem estoque (zerado) · baixo (igual ou abaixo do ponto de reposição) · ok.
 * Única regra usada no Início, em Produtos e nos alertas — os números sempre batem.
 */
export const stockStatus = (p: Product, defaultMin: number): StockStatus => {
    // Disponível = físico − reservado para pedidos autorizados ainda não entregues (mesma conta da lista de compras)
    const eq = Math.max(0, stockEquivalent(p) - reservedUnits(p) / perPack(p));
    if (eq <= 0) return 'out';
    const min = minStockOf(p, defaultMin);
    return min > 0 && eq <= min ? 'low' : 'ok';
};
