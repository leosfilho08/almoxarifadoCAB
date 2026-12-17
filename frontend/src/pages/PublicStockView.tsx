import React, { useEffect, useMemo, useState } from 'react';
import { getPublicStock, PublicStock } from '../lib/api';
import { normalize } from '../lib/format';
import { produtoTexto, apelidoEncontrado } from '../lib/search';
import { ProductInfo } from '../components/ProductInfo';
import { useRetiradaTexto } from '../lib/pickupDays';

/**
 * Consulta de estoque aberta pelo QR Code do formulário de pedido (/public/estoque).
 * Somente leitura: o professor vê o que o almoxarifado tem antes de escrever o pedido.
 */
const BADGE = {
    ok: { txt: 'Disponível', cls: 'bg-emerald-500/15 text-emerald-300' },
    low: { txt: 'Pouco', cls: 'bg-amber-500/15 text-amber-300' },
    out: { txt: 'Sem estoque', cls: 'bg-rose-500/15 text-rose-300' },
} as const;

const PublicStockView: React.FC = () => {
    const [data, setData] = useState<PublicStock | null>(null);
    const [erro, setErro] = useState('');
    const [busca, setBusca] = useState('');
    const [categoria, setCategoria] = useState('all');
    const [todos, setTodos] = useState(false);
    const pickupText = useRetiradaTexto();

    useEffect(() => { getPublicStock().then(setData).catch((e) => setErro(e.message || 'Não foi possível consultar o estoque.')); }, []);

    const categorias = useMemo(() => {
        const m = new Map<string, { id: string; name: string; n: number }>();
        (data?.items || []).filter((i) => todos || i.inStock).forEach((i) => { const c = m.get(i.categoryId || i.categoryName) || { id: i.categoryId || i.categoryName, name: i.categoryName, n: 0 }; c.n++; m.set(c.id, c); });
        return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }, [data, todos]);

    const q = normalize(busca);
    const itens = useMemo(() => (data?.items || []).filter((i) =>
        (todos || i.inStock) && (categoria === 'all' || (i.categoryId || i.categoryName) === categoria)
        && (!q || produtoTexto(i, `${i.categoryName} ${i.location}`).includes(q))), [data, q, categoria, todos]);

    if (erro) return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-950 to-ink-900 p-4">
            <div className="max-w-md w-full rounded-2xl border border-red-500/20 bg-white/10 p-8 text-center">
                <h2 className="mb-2 text-xl font-bold text-white">Estoque indisponível</h2><p className="text-red-200">{erro}</p>
            </div>
        </div>
    );
    if (!data) return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-ink-900 to-ink-800">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-400 border-t-transparent" />
        </div>
    );

    return (
        <div className="min-h-screen bg-gradient-to-br from-ink-900 via-ink-800 to-ink-900">
            <div className="border-b border-white/10 bg-white/5 px-4 py-3">
                <p className="mx-auto max-w-2xl text-sm font-bold tracking-wide text-white">GAP - Almoxarifado CAB</p>
            </div>
            <div className="mx-auto max-w-2xl space-y-4 p-4 pb-10">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/10 shadow-2xl">
                    <div className="bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-4">
                        <p className="text-xs font-semibold uppercase tracking-widest text-blue-100">Consulta</p>
                        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white" data-testid="estoque-titulo">O que temos em estoque</h1>
                    </div>
                    <div className="px-6 py-3 text-sm text-[#cbd5e1]" data-testid="estoque-resumo">
                        <b className="text-white">{data.inStock}</b> produtos disponíveis · Retirada apenas às {pickupText}. Escreva o que precisa na folha e entregue ao almoxarifado.
                    </div>
                </div>

                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar material… (ex.: papel, caneta, pano de chão)" aria-label="Buscar material" data-testid="estoque-busca"
                    className="w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-white placeholder-white/40 outline-none focus:border-blue-400" />
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria"
                        className="w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-ink-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-400">
                        <option value="all">Todas as categorias ({categorias.reduce((s, c) => s + c.n, 0)})</option>
                        {categorias.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.n})</option>)}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-[#cbd5e1]"><input type="checkbox" className="h-4 w-4" checked={todos} onChange={(e) => { setTodos(e.target.checked); setCategoria('all'); }} />Mostrar também sem estoque</label>
                </div>

                <ul className="space-y-2" data-testid="estoque-itens">
                    {itens.slice(0, 300).map((i) => (
                        <li key={i.id} className="rounded-xl border border-white/10 bg-white/10 transition hover:bg-white/15">
                            <a href={`/public/label/${i.id}`} className="flex items-center gap-3 p-3">
                                {i.thumbUrl ? <img src={i.thumbUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-white object-cover" loading="lazy" />
                                    : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs text-white/40">sem foto</span>}
                                <span className="min-w-0 flex-1">
                                    <span className="block break-words font-bold leading-snug text-white">{i.name}</span>
                                    <span className="block truncate text-xs text-[#94a3b8]">{i.categoryName}{i.description && i.description !== i.name ? ` · ${i.description}` : ''}</span>
                                    {i.location && <span className="block text-xs font-semibold text-blue-300">📍 {i.location}</span>}
                                </span>
                                <span data-status={i.status} className={`shrink-0 rounded-lg px-2.5 py-1 text-center text-xs font-extrabold ${BADGE[i.status].cls}`}>{BADGE[i.status].txt}</span>
                            </a>
                            {(i.details || (i.aliases && i.aliases.length > 0) || apelidoEncontrado(i, q)) && (
                                <ProductInfo dark className="px-3 pb-3" name={i.name} details={i.details} aliases={i.aliases} achouPor={apelidoEncontrado(i, q)} />
                            )}
                        </li>
                    ))}
                    {itens.length === 0 && <li className="py-8 text-center text-sm text-white/60">Nenhum material encontrado. Tente outra palavra.</li>}
                    {itens.length > 300 && <li className="py-3 text-center text-xs text-white/50">Mostrando 300 de {itens.length}. Use a busca para filtrar.</li>}
                </ul>
                <p className="text-center text-[11px] text-white/40">Situação do estoque, já descontando o que está reservado para outros pedidos (atualizado em {new Date(data.updatedAt).toLocaleString('pt-BR')}). Este código só mostra o estoque; o pedido é feito na folha, entregue ao almoxarifado.</p>
            </div>
        </div>
    );
};

export default PublicStockView;
