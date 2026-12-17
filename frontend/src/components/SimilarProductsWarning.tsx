import React, { useMemo } from 'react';
import type { Product } from '../types';
import { findSimilar } from '../lib/similar';
import { IconAlert } from './ui/Icons';

/**
 * Aviso de possível duplicidade: mostra produtos já cadastrados parecidos com o nome digitado.
 * Cadastrar o mesmo item duas vezes é a origem mais comum de divergência de estoque.
 */
export const SimilarProductsWarning: React.FC<{
    name: string;
    products: Product[];
    ignoreId?: string;
    /** Quando informado, exibe um botão para usar o produto existente em vez de criar outro */
    onUseExisting?: (product: Product) => void;
    /** Quando informado (edição de produto já salvo), exibe "Mesclar" para unir os dois cadastros */
    onMerge?: (product: Product) => void;
}> = ({ name, products, ignoreId, onUseExisting, onMerge }) => {
    const parecidos = useMemo(
        () => findSimilar(name, products.filter((p) => p.isActive !== false && p.id !== ignoreId)),
        [name, products, ignoreId]
    );

    if (!parecidos.length) return null;

    return (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
                <IconAlert className="h-4 w-4" />
                {parecidos.length === 1 ? 'Já existe um produto parecido' : 'Já existem produtos parecidos'}
            </p>
            <p className="mb-2 text-xs text-amber-800">{onMerge ? 'Se for o mesmo item, mescle os cadastros: o estoque soma e todas as notas ficam no produto final.' : 'Confira antes de cadastrar — o mesmo item em dois cadastros divide o estoque.'}</p>
            <ul className="space-y-1.5">
                {parecidos.map(({ item, score }) => (
                    <li key={item.id} className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-surface/70 px-3 py-2 text-sm sm:flex-row sm:items-center">
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-gray-900 break-words">{item.name}</span>
                            <span className="block text-xs text-gray-500">
                                {item.category?.name || 'Sem categoria'} · estoque {item.quantity} {item.unit}
                                {item.barcode ? ` · EAN ${item.barcode}` : ''}
                            </span>
                        </span>
                        <span className="shrink-0 self-start whitespace-nowrap rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-900 sm:self-center">{Math.round(score * 100)}% parecido</span>
                        {onMerge && (
                            <button type="button" onClick={() => onMerge(item)}
                                className="shrink-0 self-start whitespace-nowrap rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 sm:self-center">
                                Mesclar
                            </button>
                        )}
                        {onUseExisting && (
                            <button type="button" onClick={() => onUseExisting(item)}
                                className="shrink-0 self-start whitespace-nowrap rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 sm:self-center">
                                Usar este
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
};
