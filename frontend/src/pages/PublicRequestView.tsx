import React, { useEffect, useMemo, useState } from 'react';
import { getPublicCatalog, sendPublicRequest, PublicCatalog } from '../lib/api';
import { normalize } from '../lib/format';
import { produtoTexto, apelidoEncontrado } from '../lib/search';
import { ProductInfo } from '../components/ProductInfo';
import logoCAB from '../logo-cab-white.png';

type Item = { productId: string; quantity: number; unitType: 'pack' | 'fraction' };

/**
 * Pedido de material pelo QR Code do setor — SEM LOGIN.
 * Feito para o celular: poucos campos, letras grandes e nenhuma senha.
 */
const PublicRequestView: React.FC = () => {
    const token = decodeURIComponent(window.location.pathname.split('/solicitar/')[1] || '');
    const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
    const [erro, setErro] = useState('');
    const [carregando, setCarregando] = useState(true);
    const [busca, setBusca] = useState('');
    const [itens, setItens] = useState<Record<string, Item>>({});
    const [nome, setNome] = useState(() => localStorage.getItem('gap-solicitante') || '');
    const [contato, setContato] = useState(() => localStorage.getItem('gap-solicitante-contato') || '');
    const [obs, setObs] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [enviado, setEnviado] = useState<{ protocol: string; items: number } | null>(null);

    useEffect(() => {
        getPublicCatalog(token).then(setCatalog).catch((e) => setErro(e.message)).finally(() => setCarregando(false));
    }, [token]);

    const q = normalize(busca.trim());
    const lista = useMemo(() => {
        if (!catalog) return [];
        return catalog.products
            .filter((p) => p.available)
            .filter((p) => !q || produtoTexto(p, p.categoryName).includes(q));
    }, [catalog, q]);

    const escolhidos = Object.values(itens).filter((i) => i.quantity > 0);

    /** Quanto ainda é possível pedir deste produto, na unidade escolhida. */
    const limite = (p: PublicCatalog['products'][number], unitType: 'pack' | 'fraction') =>
        unitType === 'fraction' ? p.availableFractions : p.availablePacks;

    const setQtd = (id: string, quantity: number, unitType: 'pack' | 'fraction' = 'pack') => {
        const p = catalog?.products.find((x) => x.id === id);
        const max = p ? limite(p, unitType) : quantity;
        const valor = Math.max(0, Math.min(quantity, max));
        if (p && quantity > max) {
            setErro(`${p.name}: só há ${max} ${unitType === 'fraction' ? p.fractionUnit : p.unit} em estoque.`);
            window.setTimeout(() => setErro(''), 4000);
        }
        setItens((prev) => ({ ...prev, [id]: { productId: id, quantity: valor, unitType } }));
    };

    const enviar = async () => {
        const partes = nome.trim().split(/\s+/).filter((p) => p.length > 1);
        if (partes.length < 2) { setErro('Escreva nome e sobrenome — é assim que o pedido é identificado.'); return; }
        if (!escolhidos.length) { setErro('Escolha ao menos um item.'); return; }
        setErro('');
        setEnviando(true);
        try {
            const r = await sendPublicRequest(token, { requesterName: nome.trim(), requesterContact: contato.trim(), comments: obs.trim(), items: escolhidos });
            localStorage.setItem('gap-solicitante', nome.trim());
            localStorage.setItem('gap-solicitante-contato', contato.trim());
            setEnviado({ protocol: r.protocol, items: r.items });
        } catch (e: any) {
            setErro(e.message);
        } finally {
            setEnviando(false);
        }
    };

    if (carregando) {
        return <div className="flex min-h-screen items-center justify-center bg-[#0f172a]"><div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>;
    }

    if (!catalog) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0f172a] p-6 text-center">
                <img src={logoCAB} alt="Colégio Americano Batista" className="h-16 w-auto" />
                <p className="text-lg font-bold text-white">{erro || 'Código de setor inválido.'}</p>
                <p className="max-w-xs text-sm text-[#94a3b8]">Procure o almoxarifado para receber um cartaz novo.</p>
            </div>
        );
    }

    if (enviado) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0f172a] p-6 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 text-5xl">✓</div>
                <h1 className="text-2xl font-black text-white">Pedido enviado!</h1>
                <p className="text-[#cbd5e1]">Setor <b className="text-white">{catalog.sector.name}</b> · {enviado.items} item(ns)</p>
                <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-[#cbd5e1]">
                    Protocolo <b className="font-mono text-lg text-white">#{enviado.protocol}</b><br />
                    Guarde este número. O almoxarifado avisa quando estiver liberado.
                </p>
                <button onClick={() => { setEnviado(null); setItens({}); setObs(''); }} className="rounded-xl bg-primary-600 px-5 py-3 font-bold text-white">Fazer outro pedido</button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-100 pb-32">
            <header className="bg-primary-800 px-4 py-4 text-white">
                <div className="mx-auto flex max-w-2xl items-center gap-3">
                    <img src={logoCAB} alt="Colégio Americano Batista" className="h-10 w-auto" />
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">Pedido de material</p>
                        <p className="text-lg font-black leading-tight">{catalog.sector.name}</p>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-2xl space-y-4 p-4">
                <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
                    <label className="block">
                        <span className="text-sm font-bold text-gray-700">Seu nome completo *</span>
                        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome — ex.: Maria Souza"
                            list="solicitantes-conhecidos" autoComplete="name"
                            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-3 text-base text-gray-900 focus:border-primary-500 focus:outline-none" />
                        <datalist id="solicitantes-conhecidos">
                            {(catalog.knownRequesters || []).map((r) => <option key={r.name} value={r.name} />)}
                        </datalist>
                        <span className="mt-1 block text-xs text-gray-500">O pedido fica registrado no seu nome — não use nome de setor nem nome genérico.</span>
                    </label>
                    {(catalog.knownRequesters || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            <span className="text-xs text-gray-500">Já pediram aqui:</span>
                            {(catalog.knownRequesters || []).slice(0, 6).map((r) => (
                                <button key={r.name} type="button" onClick={() => { setNome(r.name); if (r.contact && !contato) setContato(r.contact); }}
                                    className="rounded-full border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:border-primary-400 hover:text-primary-700">
                                    {r.name}
                                </button>
                            ))}
                        </div>
                    )}
                    <label className="block">
                        <span className="text-sm font-bold text-gray-700">Ramal, WhatsApp ou e-mail (opcional)</span>
                        <input value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Para avisarmos quando liberar"
                            className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-3 text-base text-gray-900 focus:border-primary-500 focus:outline-none" />
                    </label>
                </div>

                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar material..."
                    className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-900 focus:border-primary-500 focus:outline-none" />

                <ul className="space-y-2">
                    {lista.map((p) => {
                        const atual = itens[p.id]?.quantity || 0;
                        const unidadeEscolhida = itens[p.id]?.unitType || 'pack';
                        const unidade = unidadeEscolhida === 'fraction' ? p.fractionUnit : p.unit;
                        const max = limite(p, unidadeEscolhida as 'pack' | 'fraction');
                        const noLimite = atual >= max;
                        return (
                            <li key={p.id} className={`rounded-2xl border bg-white p-3 ${atual ? 'border-primary-400 ring-1 ring-primary-200' : 'border-gray-200'}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white">
                                        {p.thumbUrl
                                            ? <img src={p.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
                                            : <div className="flex h-full w-full items-center justify-center text-[9px] font-semibold uppercase text-gray-300">sem foto</div>}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-gray-900 break-words">{p.name}</p>
                                        <ProductInfo name={p.name} description={p.description} details={p.details} aliases={p.aliases} achouPor={apelidoEncontrado(p, q)} />
                                        <p className="text-xs text-gray-500">{p.categoryName} · {unidade}</p>
                                        <p className={`mt-0.5 text-xs font-bold ${max <= 3 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                            Disponível: {max} {unidade}
                                            {p.fractionUnit && unidadeEscolhida === 'pack' && p.looseQuantity ? ` (+ ${p.looseQuantity} ${p.fractionUnit} avulsas)` : ''}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                        <button onClick={() => setQtd(p.id, atual - 1, itens[p.id]?.unitType)} disabled={!atual}
                                            className="h-11 w-11 rounded-xl border border-gray-300 text-xl font-bold text-gray-700 disabled:opacity-40" aria-label={`Diminuir ${p.name}`}>−</button>
                                        <span className="w-10 text-center text-lg font-black text-gray-900">{atual}</span>
                                        <button onClick={() => setQtd(p.id, atual + 1, itens[p.id]?.unitType)} disabled={noLimite}
                                            className="h-11 w-11 rounded-xl bg-primary-600 text-xl font-bold text-white disabled:opacity-40" aria-label={`Aumentar ${p.name}`}>+</button>
                                    </div>
                                </div>
                                {noLimite && atual > 0 && <p className="mt-2 text-xs font-semibold text-amber-700">Quantidade máxima disponível.</p>}
                                {p.fractionUnit && atual > 0 && (
                                    <div className="mt-2 flex gap-1 text-xs font-semibold">
                                        {(['pack', 'fraction'] as const).map((u) => (
                                            <button key={u} onClick={() => setQtd(p.id, atual, u)}
                                                className={`rounded-lg px-3 py-1.5 ${(itens[p.id]?.unitType || 'pack') === u ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                                                {u === 'pack' ? p.unit : p.fractionUnit}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                    {!lista.length && <li className="rounded-2xl bg-white p-6 text-center text-gray-500">Nenhum material encontrado.</li>}
                </ul>

                <label className="block rounded-2xl border border-gray-200 bg-white p-4">
                    <span className="text-sm font-bold text-gray-700">Observação (opcional)</span>
                    <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: preciso até sexta"
                        className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-base text-gray-900 focus:border-primary-500 focus:outline-none" />
                </label>
            </main>

            <div className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white p-3 shadow-2xl">
                <div className="mx-auto max-w-2xl">
                    {erro && <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{erro}</p>}
                    <button onClick={enviar} disabled={enviando || !escolhidos.length}
                        className="w-full rounded-2xl bg-primary-600 px-4 py-4 text-lg font-black text-white disabled:opacity-50">
                        {enviando ? 'Enviando...' : `Enviar pedido (${escolhidos.length} ${escolhidos.length === 1 ? 'item' : 'itens'})`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PublicRequestView;
