import React, { useMemo, useState } from 'react';
import type { Product, UnitType, Category } from '../../types';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { EmptyState, useDebounced } from '../ui/Common';
import { IconSearch, IconPlus, IconCheck } from '../ui/Icons';
import { cn } from '../ui/cn';
import { normalize } from '../../lib/format';
import { produtoTexto, apelidoEncontrado } from '../../lib/search';
import { ProductInfo } from '../ProductInfo';
import { isFractionable, available, unitLabel, describeStock } from '../../lib/units';

export interface PickerItem { productId: string; quantity: number; unitType: UnitType; }

interface Props {
    products: Product[];
    categories: Category[];
    selected: PickerItem[];
    onAdd: (productId: string, unitType: UnitType, quantity: number) => void;
    compact?: boolean;
}

const key = (id: string, u: UnitType) => `${id}|${u}`;

/**
 * Lista de produtos para montar pedidos: busca instantânea, filtro por categoria,
 * escolha da unidade (inteira ou fracionada) e quantidade antes de adicionar.
 */
export const ProductPicker: React.FC<Props> = ({ products, categories, selected, onAdd, compact }) => {
    const [term, setTerm] = useState('');
    const [category, setCategory] = useState('all');
    const [units, setUnits] = useState<Record<string, UnitType>>({});
    const [qtys, setQtys] = useState<Record<string, number>>({});
    const q = useDebounced(normalize(term), 150);

    const selectedKeys = useMemo(() => new Set(selected.map((i) => key(i.productId, i.unitType))), [selected]);

    const list = useMemo(() => products
        .filter((p) => p.isActive !== false && available(p, 'fraction') > 0)
        .filter((p) => category === 'all' || p.category?.id === category)
        .filter((p) => !q || produtoTexto(p).includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [products, category, q]);

    const usedCategories = useMemo(() => {
        const ids = new Set(products.filter((p) => p.isActive !== false && available(p, 'fraction') > 0).map((p) => p.category?.id));
        return categories.filter((c) => ids.has(c.id));
    }, [products, categories]);

    return (
        <div className="flex flex-col min-h-0">
            <div className="space-y-3">
                <Input placeholder="Buscar pelo nome, apelido ou descrição (ex.: pano de chão)..." value={term} onChange={(e) => setTerm(e.target.value)} icon={<IconSearch />} autoFocus={!compact} />
                <div className="flex gap-2 overflow-x-auto pb-1">
                    {[{ id: 'all', name: 'Todas' }, ...usedCategories].map((c) => (
                        <button key={c.id} onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
                            className={cn('whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                                category === c.id ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-primary-300')}>
                            {c.name}
                        </button>
                    ))}
                </div>
            </div>

            {/* Na tela "Novo pedido" a lista cresce com a página (sem rolagem dentro de rolagem); no modal fica limitada */}
            <div className={cn('mt-3', compact && 'max-h-[45vh] overflow-y-auto pr-1')} tabIndex={compact ? 0 : undefined} aria-label={compact ? 'Lista de produtos' : undefined}>
                {list.length === 0 ? (
                    <EmptyState title="Nenhum produto encontrado" description="Tente outro termo de busca ou categoria." />
                ) : (
                    <ul className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                        {list.map((p) => {
                            const frac = isFractionable(p);
                            const unitType: UnitType = units[p.id] || (frac && p.quantity === 0 ? 'fraction' : 'pack');
                            const max = available(p, unitType);
                            const k = key(p.id, unitType);
                            const qty = Math.min(qtys[k] || 1, Math.max(1, max));
                            const already = selectedKeys.has(k);
                            return (
                                <li key={p.id} className="rounded-xl border border-gray-200 bg-white p-3 hover:border-primary-300 transition-colors">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                                            {p.photo?.thumbUrl
                                                ? <img src={p.photo.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
                                                : <div className="flex h-full w-full items-center justify-center text-[9px] font-semibold uppercase text-gray-600" aria-hidden="true">sem foto</div>}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-gray-900 leading-tight">{p.name}</p>
                                            <ProductInfo name={p.name} description={p.description} details={p.details} aliases={p.aliases} achouPor={apelidoEncontrado(p, q)} />
                                        </div>
                                        <span className="chip shrink-0 bg-gray-100 text-gray-700 normal-case tracking-normal" title="Disponível em estoque"><span className="sr-only">Disponível: </span>{describeStock(p)}</span>
                                    </div>
                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        {frac && (
                                            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs font-semibold">
                                                {(['pack', 'fraction'] as UnitType[]).map((u) => (
                                                    <button key={u} disabled={available(p, u) <= 0} onClick={() => setUnits({ ...units, [p.id]: u })} aria-pressed={unitType === u}
                                                        className={cn('rounded-md px-2.5 py-1 disabled:opacity-40', unitType === u ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600')}>
                                                        {unitLabel(p, u)}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        <div className="inline-flex items-center rounded-lg border border-gray-200">
                                            <button className="h-9 w-9 text-lg font-bold text-gray-700 hover:bg-gray-100 rounded-l-lg" onClick={() => setQtys({ ...qtys, [k]: Math.max(1, qty - 1) })} aria-label={`Diminuir quantidade de ${p.name}`}>−</button>
                                            <input type="number" min={1} max={max} value={qty} onChange={(e) => setQtys({ ...qtys, [k]: Math.max(1, Math.min(max, parseInt(e.target.value, 10) || 1)) })}
                                                className="h-9 w-14 border-x border-gray-200 bg-white text-center text-sm font-bold text-gray-900 focus:outline-none" aria-label={`Quantidade de ${p.name}`} />
                                            <button className="h-9 w-9 text-lg font-bold text-gray-700 hover:bg-gray-100 rounded-r-lg" onClick={() => setQtys({ ...qtys, [k]: Math.min(max, qty + 1) })} aria-label={`Aumentar quantidade de ${p.name}`}>+</button>
                                        </div>
                                        {!frac && <span className="text-xs text-gray-600">{unitLabel(p, unitType)}</span>}
                                        <Button size="sm" className="ml-auto" variant={already ? 'secondary' : 'primary'} icon={already ? <IconCheck className="h-4 w-4" /> : <IconPlus className="h-4 w-4" />}
                                            onClick={() => { onAdd(p.id, unitType, qty); setQtys({ ...qtys, [k]: 1 }); }}>
                                            {already ? 'Somar' : 'Adicionar'}
                                        </Button>
                                    </div>
                                    {frac && unitType === 'fraction' && (
                                        <p className="mt-2 text-[11px] text-primary-700">Retirada parcial: 1 {p.unit} = {p.unitsPerPack} {p.fractionUnit}. Disponível: {max} {p.fractionUnit}.</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
};

/** Linha editável de um item já escolhido (carrinho / edição de pedido). */
export const CartLine: React.FC<{ product?: Product; item: PickerItem; onChange: (qty: number) => void; onRemove: () => void; disabled?: boolean }> = ({ product, item, onChange, onRemove, disabled }) => {
    const max = product ? available(product, item.unitType) : item.quantity;
    const over = product ? item.quantity > max : false;
    return (
        <div className={cn('flex items-center gap-3 rounded-xl border bg-white p-3', over ? 'border-amber-300' : 'border-gray-200')}>
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900" title={product?.name}>{product?.name || 'Produto não encontrado'}</p>
                <p className={cn('text-xs', over ? 'text-amber-700 font-semibold' : 'text-gray-500')}>
                    {over ? `Acima do disponível (${max} ${unitLabel(product, item.unitType)})` : unitLabel(product, item.unitType)}
                    {item.unitType === 'fraction' && product ? ` · retirada parcial de ${product.unit}` : ''}
                </p>
            </div>
            <div className="inline-flex items-center rounded-lg border border-gray-200">
                <button disabled={disabled} className="h-9 w-9 font-bold text-gray-700 hover:bg-gray-100 rounded-l-lg" onClick={() => onChange(item.quantity - 1)} aria-label={`Diminuir quantidade de ${product?.name || 'item'}`}>−</button>
                <input disabled={disabled} type="number" min={0} value={item.quantity} onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
                    className="h-9 w-14 border-x border-gray-200 bg-white text-center text-sm font-bold text-gray-900 focus:outline-none" aria-label={`Quantidade de ${product?.name || 'item'}`} />
                <button disabled={disabled} className="h-9 w-9 font-bold text-gray-700 hover:bg-gray-100 rounded-r-lg" onClick={() => onChange(item.quantity + 1)} aria-label={`Aumentar quantidade de ${product?.name || 'item'}`}>+</button>
            </div>
            <button disabled={disabled} onClick={onRemove} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${product?.name || 'item'}`}>✕</button>
        </div>
    );
};
