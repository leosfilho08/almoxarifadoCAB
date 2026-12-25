import React, { useEffect, useMemo, useState } from 'react';
import { getPublicCatalog, sendPublicRequest, PublicCatalog } from '../lib/api';
import { normalize } from '../lib/format';
import { produtoTexto, apelidoEncontrado } from '../lib/search';
import { ProductInfo } from '../components/ProductInfo';
import logoColor from '../logo-cab.png';
import logoWhite from '../logo-cab-white.png';
import { ThemeToggle } from '../components/ThemeToggle';
import { IconSearch, IconX, IconCheck } from '../components/ui/Icons';

type Item = { productId: string; quantity: number; unitType: 'pack' | 'fraction' };

/**
 * Pedido de material pelo QR Code do setor — SEM LOGIN.
 * Celular: uma coluna, poucos campos, letras grandes e botão de enviar fixo embaixo.
 * Computador: catálogo em grade à esquerda e, à direita, quem está pedindo + resumo do pedido sempre à vista.
 * Segue o tema da aplicação (claro, escuro azul-marinho ou o do sistema).
 */
const PublicRequestView: React.FC = () => {
    const token = decodeURIComponent(window.location.pathname.split('/solicitar/')[1] || '');
    const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
    const [erro, setErro] = useState('');
    const [carregando, setCarregando] = useState(true);
    const [busca, setBusca] = useState('');
    const [categoria, setCategoria] = useState('');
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
            .filter((p) => !categoria || p.categoryName === categoria)
            .filter((p) => !q || produtoTexto(p, p.categoryName).includes(q));
    }, [catalog, q, categoria]);
    const categorias = useMemo(() => Array.from(new Set((catalog?.products || []).filter((p) => p.available).map((p) => p.categoryName).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR')), [catalog]);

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

    const Logo = ({ className = 'h-9 w-auto' }: { className?: string }) => (
        <>
            <img src={logoColor} alt="Colégio Americano Batista" className={`${className} dark:hidden`} />
            <img src={logoWhite} alt="Colégio Americano Batista" className={`${className} hidden dark:block`} />
        </>
    );
    const Topo = ({ titulo }: { titulo?: string }) => (
        <header className="border-b border-gray-200 bg-white">
            <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3 lg:max-w-7xl lg:px-6">
                <Logo />
                <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-gray-500">Pedido de material</p>
                    <p className="truncate text-lg font-semibold leading-tight text-gray-900" data-testid="setor-nome">{titulo || catalog?.sector.name}</p>
                </div>
                <ThemeToggle />
            </div>
        </header>
    );
    const campo = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-base text-gray-900 placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 dark:bg-gray-50';

    if (carregando) {
        return <div className="flex min-h-screen items-center justify-center bg-gray-100"><div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>;
    }

    if (!catalog) {
        return (
            <div className="flex min-h-screen flex-col bg-gray-100">
                <Topo titulo="Pedido de material" />
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
                    <p className="text-lg font-semibold text-gray-900">{erro || 'Código de setor inválido.'}</p>
                    <p className="max-w-xs text-sm text-gray-500">O cartaz pode ter sido trocado. Se precisar de material agora, peça pessoalmente no almoxarifado.</p>
                </div>
            </div>
        );
    }

    if (enviado) {
        return (
            <div className="flex min-h-screen flex-col bg-gray-100">
                <Topo />
                <div className="flex flex-1 items-center justify-center p-4">
                    <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-6 text-center">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><IconCheck className="h-8 w-8" /></div>
                        <h1 className="text-2xl font-semibold text-gray-900">Pedido enviado!</h1>
                        <p className="text-gray-600">Setor <b className="text-gray-900">{catalog.sector.name}</b> · {enviado.items === 1 ? '1 item' : `${enviado.items} itens`}</p>
                        <p className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                            Protocolo <b className="font-mono text-lg text-gray-900">#{enviado.protocol}</b><br />
                            Guarde este número. O almoxarifado avisa quando estiver liberado.
                        </p>
                        <button onClick={() => { setEnviado(null); setItens({}); setObs(''); }} className="w-full rounded-lg bg-primary-600 px-5 py-3 font-semibold text-white hover:bg-primary-700">Fazer outro pedido</button>
                    </div>
                </div>
            </div>
        );
    }

    const conhecidos = catalog.knownRequesters || [];
    const nomeDe = (id: string) => catalog.products.find((p) => p.id === id);

    return (
        <div className="min-h-screen bg-gray-100 pb-32 lg:pb-10">
            <Topo />

            <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 lg:grid lg:max-w-7xl lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-6 lg:p-6">
                {/* Catálogo */}
                <section className="order-2 min-w-0 space-y-3 lg:order-none lg:col-start-1 lg:row-start-1">
                    <div className="space-y-2 lg:sticky lg:top-0 lg:z-10 lg:-mx-1 lg:bg-gray-100 lg:px-1 lg:pb-2 lg:pt-1">
                        <div className="relative">
                            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar material…" aria-label="Buscar material" data-testid="busca-material"
                                className="w-full rounded-lg border border-gray-300 bg-white py-3 pl-10 pr-10 text-base text-gray-900 placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25" />
                            {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-gray-500 hover:bg-gray-100"><IconX className="h-4 w-4" /></button>}
                        </div>
                        {categorias.length > 1 && (
                            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" role="tablist" aria-label="Categorias">
                                {['', ...categorias].map((c) => (
                                    <button key={c || 'todas'} type="button" role="tab" aria-selected={categoria === c} onClick={() => setCategoria(c)} data-testid={`cat-${c || 'todas'}`}
                                        className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${categoria === c ? 'border-primary-500 bg-primary-100 text-primary-800' : 'border-gray-300 bg-white text-gray-600 hover:border-primary-400 hover:text-gray-900'}`}>
                                        {c || 'Todas'}
                                    </button>
                                ))}
                            </div>
                        )}
                        <p className="hidden text-xs text-gray-500 lg:block">{lista.length} material(is){escolhidos.length ? ` · ${escolhidos.length} no pedido` : ''}</p>
                    </div>

                    <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
                        {lista.map((p) => {
                            const atual = itens[p.id]?.quantity || 0;
                            const unidadeEscolhida = itens[p.id]?.unitType || 'pack';
                            const unidade = unidadeEscolhida === 'fraction' ? p.fractionUnit : p.unit;
                            const max = limite(p, unidadeEscolhida as 'pack' | 'fraction');
                            const noLimite = atual >= max;
                            return (
                                <li key={p.id} data-testid={`item-${p.id}`} className={`flex flex-col rounded-xl border bg-white p-3 ${atual ? 'border-primary-400 ring-1 ring-primary-200' : 'border-gray-200'}`}>
                                    <div className="flex items-start gap-3 sm:flex-1 sm:flex-col">
                                        <div className="flex min-w-0 flex-1 items-start gap-3 sm:w-full">
                                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                                                {p.thumbUrl
                                                    ? <img src={p.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
                                                    : <div className="flex h-full w-full items-center justify-center text-[9px] font-medium uppercase text-gray-400">sem foto</div>}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold text-gray-900 break-words [overflow-wrap:anywhere]">{p.name}</p>
                                                <ProductInfo name={p.name} description={p.description} details={p.details} aliases={p.aliases} achouPor={apelidoEncontrado(p, q)} />
                                                <p className="text-xs text-gray-500">{p.categoryName} · {unidade}</p>
                                                <p className={`mt-0.5 text-xs font-semibold ${max <= 3 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                                    Disponível: {max} {unidade}
                                                    {p.fractionUnit && unidadeEscolhida === 'pack' && p.looseQuantity ? ` (+ ${p.looseQuantity} ${p.fractionUnit} avulsas)` : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1 sm:self-end">
                                            <button onClick={() => setQtd(p.id, atual - 1, itens[p.id]?.unitType)} disabled={!atual}
                                                className="h-11 w-11 rounded-lg border border-gray-300 text-xl font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40" aria-label={`Diminuir ${p.name}`}>−</button>
                                            <span className="w-10 text-center text-lg font-semibold text-gray-900" data-testid={`qtd-${p.id}`}>{atual}</span>
                                            <button onClick={() => setQtd(p.id, atual + 1, itens[p.id]?.unitType)} disabled={noLimite}
                                                className="h-11 w-11 rounded-lg bg-primary-600 text-xl font-semibold text-white hover:bg-primary-700 disabled:opacity-40" aria-label={`Aumentar ${p.name}`}>+</button>
                                        </div>
                                    </div>
                                    {noLimite && atual > 0 && <p className="mt-2 text-xs font-semibold text-amber-700">Quantidade máxima disponível.</p>}
                                    {p.fractionUnit && atual > 0 && (
                                        <div className="mt-2 flex gap-1 text-xs font-medium">
                                            {(['pack', 'fraction'] as const).map((u) => (
                                                <button key={u} onClick={() => setQtd(p.id, atual, u)}
                                                    className={`rounded-md px-3 py-1.5 ${(itens[p.id]?.unitType || 'pack') === u ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:text-gray-900'}`}>
                                                    {u === 'pack' ? p.unit : p.fractionUnit}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                        {!lista.length && <li className="rounded-xl border border-gray-200 bg-white p-6 text-center text-gray-500 sm:col-span-2 xl:col-span-3">Nenhum material encontrado.</li>}
                    </ul>
                </section>

                {/* Quem pede + resumo (no PC fica fixo ao lado; no celular se espalha em volta do catálogo) */}
                <aside className="contents lg:col-start-2 lg:row-start-1 lg:block lg:max-h-[calc(100vh-2rem)] lg:space-y-4 lg:self-start lg:overflow-y-auto lg:sticky lg:top-4">
                    <div className="order-1 space-y-3 rounded-xl border border-gray-200 bg-white p-4 lg:order-none">
                        <label className="block">
                            <span className="text-sm font-semibold text-gray-700">Seu nome completo *</span>
                            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome — ex.: Maria Souza"
                                list="solicitantes-conhecidos" autoComplete="name" data-testid="campo-nome" className={campo} />
                            <datalist id="solicitantes-conhecidos">
                                {conhecidos.map((r) => <option key={r.name} value={r.name} />)}
                            </datalist>
                            <span className="mt-1 block text-xs text-gray-500">O pedido fica registrado no seu nome — não use nome de setor nem nome genérico.</span>
                        </label>
                        {conhecidos.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-gray-500">Já pediram aqui:</span>
                                {conhecidos.slice(0, 6).map((r) => (
                                    <button key={r.name} type="button" onClick={() => { setNome(r.name); if (r.contact && !contato) setContato(r.contact); }}
                                        className="rounded-full border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:border-primary-400 hover:text-primary-700">
                                        {r.name}
                                    </button>
                                ))}
                            </div>
                        )}
                        <label className="block">
                            <span className="text-sm font-semibold text-gray-700">Ramal, WhatsApp ou e-mail (opcional)</span>
                            <input value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Para avisarmos quando liberar" className={campo} />
                        </label>
                    </div>

                    <div className="order-3 space-y-3 lg:order-none">
                        {/* Resumo do pedido: só no PC (no celular a contagem está no botão e nos cartões) */}
                        <div className="hidden rounded-xl border border-gray-200 bg-white lg:block" data-testid="resumo-pedido">
                            <p className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900">Seu pedido {escolhidos.length > 0 && <span className="font-normal text-gray-500">· {escolhidos.length} {escolhidos.length === 1 ? 'item' : 'itens'}</span>}</p>
                            {escolhidos.length === 0
                                ? <p className="px-4 py-6 text-center text-sm text-gray-500">Escolha os materiais ao lado. Eles aparecem aqui.</p>
                                : (
                                    <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto">
                                        {escolhidos.map((i) => {
                                            const p = nomeDe(i.productId);
                                            if (!p) return null;
                                            return (
                                                <li key={i.productId} className="flex items-center gap-2 px-4 py-2 text-sm">
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate font-medium text-gray-900" title={p.name}>{p.name}</p>
                                                        <p className="text-xs text-gray-500">{i.quantity} {i.unitType === 'fraction' ? p.fractionUnit : p.unit}</p>
                                                    </div>
                                                    <button onClick={() => setQtd(i.productId, 0, i.unitType)} aria-label={`Remover ${p.name}`} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"><IconX className="h-4 w-4" /></button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                        </div>

                        <label className="block rounded-xl border border-gray-200 bg-white p-4">
                            <span className="text-sm font-semibold text-gray-700">Observação (opcional)</span>
                            <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: preciso até sexta" className={campo} />
                        </label>

                        {/* Barra de envio: fixa no rodapé no celular, dentro do painel no PC */}
                        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white p-3 shadow-2xl lg:sticky lg:inset-x-auto lg:bottom-0 lg:border-0 lg:bg-gray-100 lg:p-0 lg:pt-2 lg:shadow-none">
                            <div className="mx-auto max-w-2xl">
                                {erro && <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{erro}</p>}
                                <button onClick={enviar} disabled={enviando || !escolhidos.length} data-testid="enviar-pedido"
                                    className="w-full rounded-xl bg-primary-600 px-4 py-4 text-lg font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
                                    {enviando ? 'Enviando...' : `Enviar pedido (${escolhidos.length} ${escolhidos.length === 1 ? 'item' : 'itens'})`}
                                </button>
                            </div>
                        </div>
                    </div>
                </aside>
            </main>
        </div>
    );
};

export default PublicRequestView;
