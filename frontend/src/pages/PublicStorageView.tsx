import React, { useEffect, useMemo, useState } from 'react';
import { getPublicStorage, PublicStorage } from '../lib/api';
import { normalize } from '../lib/format';
import { produtoTexto } from '../lib/search';

/**
 * Página aberta pelo QR Code de um armário/prateleira (/public/local/:id).
 * O QR guarda só o id do local: a lista é sempre a do cadastro atual, então a etiqueta nunca fica desatualizada.
 */
const PublicStorageView: React.FC = () => {
    const [data, setData] = useState<PublicStorage | null>(null);
    const [erro, setErro] = useState('');
    const [busca, setBusca] = useState('');

    useEffect(() => {
        const id = window.location.pathname.split('/').filter(Boolean).pop() || '';
        getPublicStorage(id).then(setData).catch((e) => setErro(e.message || 'Não foi possível abrir este local.'));
    }, []);

    const q = normalize(busca);
    const itens = useMemo(() => (data?.items || []).filter((i) => !q || produtoTexto(i, i.categoryName).includes(q)), [data, q]);

    if (erro) return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-950 to-ink-900 p-4">
            <div className="max-w-md w-full rounded-2xl border border-red-500/20 bg-white/10 p-8 text-center">
                <h2 className="mb-2 text-xl font-bold text-white">Local não encontrado</h2><p className="text-red-200">{erro}</p>
            </div>
        </div>
    );
    if (!data) return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-ink-900 to-ink-800">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-400 border-t-transparent" />
        </div>
    );

    const { location } = data;
    return (
        <div className="min-h-screen bg-gradient-to-br from-ink-900 via-ink-800 to-ink-900">
            <div className="border-b border-white/10 bg-white/5 px-4 py-3">
                <p className="mx-auto max-w-2xl text-sm font-bold tracking-wide text-white">GAP - Almoxarifado CAB</p>
            </div>
            <div className="mx-auto max-w-2xl space-y-4 p-4 pb-10">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/10 shadow-2xl">
                    <div className="bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-4">
                        <p className="text-xs font-semibold uppercase tracking-widest text-blue-100">{location.kind}</p>
                        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-white" data-testid="local-nome">{location.name}</h1>
                        {location.note && <p className="mt-1 text-sm text-blue-100">{location.note}</p>}
                    </div>
                    <div className="px-6 py-3 text-sm text-[#cbd5e1]" data-testid="local-resumo">
                        {data.items.length === 0 ? 'Nenhum item cadastrado neste local.' : <><b className="text-white">{data.items.length}</b> {data.items.length === 1 ? 'item guardado aqui' : 'itens guardados aqui'}</>}
                    </div>
                </div>

                {data.items.length > 6 && (
                    <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar neste local…" aria-label="Buscar neste local"
                        className="w-full rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-white placeholder-white/40 outline-none focus:border-blue-400" />
                )}

                <ul className="space-y-2" data-testid="local-itens">
                    {itens.map((i) => (
                        <li key={i.id}>
                            <a href={`/public/label/${i.id}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/10 p-3 transition hover:bg-white/15">
                                {i.thumbUrl ? <img src={i.thumbUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-white object-cover" loading="lazy" />
                                    : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs text-white/40">sem foto</span>}
                                <span className="min-w-0 flex-1">
                                    <span className="block break-words font-bold leading-snug text-white">{i.name}</span>
                                    <span className="block truncate text-xs text-[#94a3b8]">{i.categoryName}{i.description && i.description !== i.name ? ` · ${i.description}` : ''}</span>
                                </span>
                                <span className={`shrink-0 rounded-lg px-2.5 py-1 text-right text-sm font-extrabold ${i.inStock ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                                    {i.inStock ? <>{i.quantity} <span className="text-[10px] font-bold uppercase">{i.unit}</span>{i.looseQuantity ? <span className="block text-[10px] font-semibold">+ {i.looseQuantity} {i.fractionUnit}</span> : null}</> : 'Sem estoque'}
                                </span>
                            </a>
                        </li>
                    ))}
                    {data.items.length > 0 && itens.length === 0 && <li className="py-6 text-center text-sm text-white/60">Nenhum item encontrado.</li>}
                </ul>
                <p className="text-center text-[11px] text-white/40">Saldo do sistema no momento da leitura. Divergência? Avise o almoxarifado.</p>
            </div>
        </div>
    );
};

export default PublicStorageView;
