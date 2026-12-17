import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconSearch } from './ui/Icons';
import { cn } from './ui/cn';

export type Comando = { id: string; titulo: string; grupo: string; icone?: React.ReactNode; atalho?: string; executar: () => void };

/** Tira acentos e caixa para comparar o que a pessoa digitou. */
export const normalizarComando = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Filtra e ordena: título que começa com o termo vem primeiro, depois quem contém, depois quem só combina no grupo. */
export const filtrarComandos = (itens: Comando[], termo: string): Comando[] => {
    const t = normalizarComando(termo);
    if (!t) return itens;
    const pontos = (c: Comando) => {
        const titulo = normalizarComando(c.titulo);
        if (titulo.startsWith(t)) return 3;
        if (titulo.split(/\s+/).some((p) => p.startsWith(t))) return 2;
        if (titulo.includes(t)) return 1;
        return normalizarComando(c.grupo).includes(t) ? 0.5 : 0;
    };
    return itens.map((c) => ({ c, p: pontos(c) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).map((x) => x.c);
};

/**
 * Paleta de comandos (Ctrl K / ⌘ K): ir a qualquer tela ou executar uma ação sem tirar a mão do teclado.
 * ↑ ↓ escolhem, Enter executa, Esc fecha.
 */
export const CommandPalette: React.FC<{ aberta: boolean; aoFechar: () => void; comandos: Comando[] }> = ({ aberta, aoFechar, comandos }) => {
    const [termo, setTermo] = useState('');
    const [ativo, setAtivo] = useState(0);
    const campo = useRef<HTMLInputElement>(null);
    const lista = useRef<HTMLUListElement>(null);
    const base = useId();

    const resultados = useMemo(() => filtrarComandos(comandos, termo), [comandos, termo]);
    useEffect(() => { if (aberta) { setTermo(''); setAtivo(0); setTimeout(() => campo.current?.focus(), 0); } }, [aberta]);
    useEffect(() => setAtivo(0), [termo]);
    useEffect(() => { lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [ativo]);

    useEffect(() => {
        if (!aberta) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, [aberta]);

    if (!aberta) return null;

    const executar = (c?: Comando) => { if (!c) return; aoFechar(); c.executar(); };
    const aoTeclar = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') { e.preventDefault(); aoFechar(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((a) => (resultados.length ? (a + 1) % resultados.length : 0)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => (resultados.length ? (a - 1 + resultados.length) % resultados.length : 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); executar(resultados[ativo]); }
    };

    let grupoAnterior = '';
    return createPortal(
        <div className="fixed inset-0 z-[90] flex items-start justify-center bg-ink-950/55 glass-blur px-3 pt-[12vh] animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
            <div role="dialog" aria-modal="true" aria-label="Paleta de comandos" onKeyDown={aoTeclar}
                className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl animate-scale-in">
                <div className="flex items-center gap-2 border-b border-gray-200 px-3">
                    <IconSearch className="h-4 w-4 shrink-0 text-gray-400" />
                    <input ref={campo} value={termo} onChange={(e) => setTermo(e.target.value)} role="combobox" aria-expanded="true" aria-controls={`${base}-lista`}
                        aria-activedescendant={resultados[ativo] ? `${base}-${resultados[ativo].id}` : undefined} aria-label="Buscar tela ou ação"
                        placeholder="Ir para uma tela ou fazer uma ação…" className="h-12 min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400" />
                    <span className="kbd">Esc</span>
                </div>
                <ul ref={lista} id={`${base}-lista`} role="listbox" className="overflow-y-auto p-1.5">
                    {resultados.length === 0 && <li className="px-3 py-8 text-center text-sm text-gray-500">Nada encontrado para “{termo}”.</li>}
                    {resultados.map((c, i) => {
                        const cabecalho = c.grupo !== grupoAnterior; grupoAnterior = c.grupo;
                        return (
                            <React.Fragment key={c.id}>
                                {cabecalho && !termo && <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-medium text-gray-500">{c.grupo}</li>}
                                <li id={`${base}-${c.id}`} role="option" aria-selected={i === ativo} onMouseMove={() => setAtivo(i)} onClick={() => executar(c)}
                                    className={cn('flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm', i === ativo ? 'bg-gray-100 text-gray-900' : 'text-gray-800')}>
                                    <span className="text-gray-400" aria-hidden="true">{c.icone}</span>
                                    <span className="min-w-0 flex-1 truncate">{c.titulo}</span>
                                    {termo && <span className="text-xs text-gray-500">{c.grupo}</span>}
                                    {c.atalho && <span className="kbd">{c.atalho}</span>}
                                    {i === ativo && <span className="kbd">↵</span>}
                                </li>
                            </React.Fragment>
                        );
                    })}
                </ul>
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                    <span><span className="kbd">↑</span> <span className="kbd">↓</span> navegar</span><span><span className="kbd">↵</span> abrir</span><span><span className="kbd">Esc</span> fechar</span>
                </div>
            </div>
        </div>,
        document.body
    );
};
