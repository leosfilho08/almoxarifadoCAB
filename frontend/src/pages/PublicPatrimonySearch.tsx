import React, { useEffect, useRef, useState } from 'react';
import { searchPublicPatrimony, PublicPatrimonySearch as Resp } from '../lib/api';
import { categoriaDoBem } from '../lib/patrimonyCategory';
import { CategoryIcon } from '../components/PatrimonyCategory';
import logoCAB from '../logo-cab-white.png';

/**
 * Consulta pública de patrimônio (sem login): pesquisa por nome/etiqueta e navega por categoria.
 * Porta de entrada da plaqueta — o QR leva direto ao bem; daqui se acha qualquer outro.
 */
const PublicPatrimonySearch: React.FC = () => {
    const [q, setQ] = useState(() => new URLSearchParams(window.location.search).get('q') || '');
    const [categoria, setCategoria] = useState<string | undefined>(() => {
        const c = new URLSearchParams(window.location.search).get('categoria');
        return c === null ? undefined : c;
    });
    const [dados, setDados] = useState<Resp | null>(null);
    const [erro, setErro] = useState('');
    const [carregando, setCarregando] = useState(true);
    const seq = useRef(0);

    useEffect(() => {
        const minha = ++seq.current;
        const t = setTimeout(() => {
            setCarregando(true);
            searchPublicPatrimony(q.trim(), categoria)
                .then((d) => { if (minha === seq.current) { setDados(d); setErro(''); } })
                .catch((e) => { if (minha === seq.current) setErro(e.message); })
                .finally(() => { if (minha === seq.current) setCarregando(false); });
        }, q ? 250 : 0);
        return () => clearTimeout(t);
    }, [q, categoria]);

    const abrir = (tag: string) => { window.location.href = `/public/patrimonio/${encodeURIComponent(tag)}`; };
    const buscando = q.trim().length >= 2 || categoria !== undefined;
    const nomeCategoria = categoria === undefined ? '' : (categoria || 'Sem categoria');

    return (
        <div className="min-h-screen bg-gradient-to-br from-ink-900 via-ink-800 to-ink-900 px-4 py-6">
            <div className="mx-auto w-full max-w-2xl">
                <div className="mb-5 flex items-center gap-3">
                    <img src={logoCAB} alt="Colégio Americano Batista" className="h-11 w-auto" />
                    <div><p className="text-sm font-black uppercase tracking-widest text-white">Consulta de patrimônio</p><p className="text-xs text-[#94a3b8]">Colégio Americano Batista</p></div>
                </div>

                <input value={q} onChange={(e) => setQ(e.target.value)} type="search" inputMode="search" autoFocus
                    placeholder="Nome do bem ou número da etiqueta..." aria-label="Buscar bem"
                    className="w-full rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 text-base text-white placeholder-[#94a3b8] outline-none focus:border-primary-400" />

                {categoria !== undefined && (
                    <button onClick={() => setCategoria(undefined)} className="mt-3 text-sm font-bold text-primary-300 hover:underline">← Todas as categorias</button>
                )}

                {erro && <p className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200" role="alert">{erro}</p>}

                {!buscando && dados && (
                    <>
                        <p className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">Categorias</p>
                        <div className="grid grid-cols-2 gap-3" data-testid="categorias">
                            {dados.categorias.map((c) => {
                                const cat = categoriaDoBem(c.raw);
                                return (
                                    <button key={c.raw || 'sem'} onClick={() => setCategoria(c.raw)}
                                        className="flex flex-col items-start gap-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-left active:bg-white/10">
                                        <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ color: cat.color, background: `${cat.color}26` }}><CategoryIcon cat={cat} className="h-5 w-5" /></span>
                                        <span className="text-sm font-bold leading-tight text-white break-words">{c.name}</span>
                                        <span className="text-xs text-[#94a3b8]">{c.total.toLocaleString('pt-BR')} {c.total === 1 ? 'bem' : 'bens'}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                {buscando && dados && (
                    <div className="mt-5">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">
                            {nomeCategoria ? `${nomeCategoria} · ` : ''}{dados.resultados.length === 0 ? 'Nenhum resultado' : `${dados.resultados.length}${dados.resultados.length >= dados.limite ? '+' : ''} resultado(s)`}
                        </p>
                        <ul className="space-y-2" data-testid="resultados">
                            {dados.resultados.map((b) => {
                                const cat = categoriaDoBem({ classification: b.classification, name: b.name });
                                return (
                                    <li key={b.tagNumber}>
                                        <button onClick={() => abrir(b.tagNumber)} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-left active:bg-white/10">
                                            {b.thumbUrl ? <img src={b.thumbUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" loading="lazy" />
                                                : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ color: cat.color, background: `${cat.color}26` }}><CategoryIcon cat={cat} className="h-5 w-5" /></span>}
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center justify-between gap-2"><span className="font-mono text-sm font-black text-white">#{b.tagNumber}</span>{b.status !== 'Ativo' && <span className="text-[10px] font-bold uppercase text-amber-300">{b.status}</span>}</span>
                                                <span className="block text-sm font-semibold text-white break-words">{b.name}</span>
                                                <span className="block text-xs text-[#94a3b8] break-words">{[b.sectorName, b.locationName].filter(Boolean).join(' · ') || 'Local não informado'}</span>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {dados.resultados.length >= dados.limite && <p className="mt-3 text-center text-xs text-[#94a3b8]">Mostrando os primeiros {dados.limite}. Digite mais letras para afinar a busca.</p>}
                    </div>
                )}
                {carregando && !dados && <div className="mt-10 flex justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>}
            </div>
        </div>
    );
};

export default PublicPatrimonySearch;
