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
}> = ({ name, products, ignoreId, onUseExisting }) => {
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
            <p className="mb-2 text-xs text-amber-800">Confira antes de cadastrar — o mesmo item em dois cadastros divide o estoque.</p>
            <ul className="space-y-1.5">
                {parecidos.map(({ item, score }) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-sm">
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-gray-900 break-words">{item.name}</span>
                            <span className="block text-xs text-gray-500">
                                {item.category?.name || 'Sem categoria'} · estoque {item.quantity} {item.unit}
                                {item.barcode ? ` · EAN ${item.barcode}` : ''}
                            </span>
                        </span>
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-900">{Math.round(score * 100)}% parecido</span>
                        {onUseExisting && (
                            <button type="button" onClick={() => onUseExisting(item)}
                                className="rounded-lg border border-amber-400 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100">
                                Usar este
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
};
