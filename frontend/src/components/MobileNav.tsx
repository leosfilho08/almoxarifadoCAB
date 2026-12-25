import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './ui/cn';
import { IconBell, IconLogout, IconMenu, IconSearch, IconX, IconRefresh } from './ui/Icons';
import { ThemeSelector } from './ThemeToggle';

export type ItemMenu = { name: string; view: string; icon?: React.ReactNode; badge?: number };
export type SecaoMenu = { name: string; links: ItemMenu[] };

const RECENTES_KEY = 'gap-menu-recentes';
const lerRecentes = (): string[] => {
    try { const v = JSON.parse(localStorage.getItem(RECENTES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
/** Sem acento e sem maiúscula, para "usuarios" achar "Usuários". */
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const filtrarSecoes = (secoes: SecaoMenu[], busca: string): SecaoMenu[] => {
    const termo = semAcento(busca.trim());
    if (!termo) return secoes;
    return secoes.map((s) => ({ ...s, links: s.links.filter((l) => semAcento(l.name).includes(termo)) })).filter((s) => s.links.length);
};

interface Props {
    activeView: string;
    atalhos: ItemMenu[];
    secoes: SecaoMenu[];
    avisos: number;
    avisosAbertos: boolean;
    onAvisos: () => void;
    onIr: (view: string) => void;
    usuario?: { name?: string; role?: string } | null;
    onSair: () => void;
    onSenha: () => void;
    onSincronizar: () => void;
    sincronizando: boolean;
}

const Bolinha: React.FC<{ n?: number; cor?: string }> = ({ n, cor = 'bg-amber-400 text-amber-950' }) => (
    n ? <span className={cn('absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold', cor)}>{n > 9 ? '9+' : n}</span> : null
);

/** Navegação do celular: barra fixa embaixo e, em "Menu", uma tela com busca, recentes e seções. */
export const MobileNav: React.FC<Props> = ({ activeView, atalhos, secoes, avisos, avisosAbertos, onAvisos, onIr, usuario, onSair, onSenha, onSincronizar, sincronizando }) => {
    const [aberto, setAberto] = useState(false);
    const [busca, setBusca] = useState('');
    const [expandida, setExpandida] = useState<string | null>(null);
    const [recentes, setRecentes] = useState<string[]>(lerRecentes);

    // Guarda as últimas telas visitadas (menos o início, que já está na barra)
    useEffect(() => {
        if (activeView === 'home') return;
        setRecentes((r) => {
            const novo = [activeView, ...r.filter((v) => v !== activeView)].slice(0, 6);
            try { localStorage.setItem(RECENTES_KEY, JSON.stringify(novo)); } catch { /* sem armazenamento: vale só nesta visita */ }
            return novo;
        });
    }, [activeView]);

    const todos = useMemo(() => secoes.flatMap((s) => s.links), [secoes]);
    const listaRecentes = recentes.filter((v) => v !== activeView).map((v) => todos.find((l) => l.view === v)).filter(Boolean).slice(0, 3) as ItemMenu[];
    const visiveis = filtrarSecoes(secoes, busca);

    const abrir = () => {
        if (avisosAbertos) onAvisos();
        setBusca('');
        setExpandida(secoes.find((s) => s.links.some((l) => l.view === activeView))?.name ?? secoes[0]?.name ?? null);
        setAberto(true);
    };
    const ir = (view: string) => { setAberto(false); onIr(view); };

    useEffect(() => {
        if (!aberto) return;
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
        const antes = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', tecla);
        return () => { document.body.style.overflow = antes; document.removeEventListener('keydown', tecla); };
    }, [aberto]);

    const aba = (ativa: boolean) => cn('flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium', ativa ? 'text-primary-700 font-semibold' : 'text-gray-600');

    return createPortal(
        <div className="lg:hidden print:hidden">
            <nav aria-label="Atalhos" className="fixed inset-x-0 bottom-0 z-[45] flex h-14 border-t border-gray-200 bg-white">
                {atalhos.map((a) => (
                    <button key={a.view} type="button" onClick={() => ir(a.view)} aria-current={activeView === a.view ? 'page' : undefined} className={aba(activeView === a.view && !avisosAbertos)}>
                        <span className="relative">{a.icon}<Bolinha n={a.badge} /></span><span className="max-w-full truncate">{a.name}</span>
                    </button>
                ))}
                <button type="button" onClick={onAvisos} aria-expanded={avisosAbertos} aria-label={avisos ? `Alertas (${avisos} não lidos)` : 'Alertas'} className={aba(avisosAbertos)}>
                    <span className="relative"><IconBell className="h-5 w-5" /><Bolinha n={avisos} cor="bg-rose-500 text-white" /></span><span>Alertas</span>
                </button>
                <button type="button" onClick={abrir} aria-expanded={aberto} aria-haspopup="dialog" className={aba(aberto)}>
                    <IconMenu className="h-5 w-5" /><span>Menu</span>
                </button>
            </nav>

            {aberto && (
                <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-[58] overflow-y-auto overscroll-contain bg-white px-4 pb-6 animate-fade-in">
                    <div className="flex h-14 items-center justify-between">
                        <h2 className="text-lg font-semibold text-gray-900">Menu</h2>
                        <button type="button" onClick={() => setAberto(false)} aria-label="Fechar menu" className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-gray-700"><IconX /></button>
                    </div>
                    <label className="flex h-11 items-center gap-2 rounded-lg border border-gray-300 px-3 text-gray-500">
                        <IconSearch className="h-4 w-4 shrink-0" />
                        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar no menu" aria-label="Buscar no menu"
                            className="h-full w-full border-0 bg-transparent p-0 text-base text-gray-900 outline-none focus:ring-0" />
                    </label>

                    {!busca && listaRecentes.length > 0 && (
                        <div className="mt-4">
                            <p className="text-xs font-medium text-gray-500">Recentes</p>
                            <div className="mt-1 flex flex-wrap gap-2">
                                {listaRecentes.map((l) => (
                                    <button key={l.view} type="button" onClick={() => ir(l.view)} className="min-h-[36px] rounded-full border border-gray-200 px-3 text-sm text-gray-800">{l.name}</button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
                        {visiveis.map((s) => {
                            const mostrar = !!busca || expandida === s.name;
                            return (
                                <div key={s.name}>
                                    <button type="button" aria-expanded={mostrar} onClick={() => setExpandida(mostrar ? null : s.name)}
                                        className="flex min-h-[48px] w-full items-center justify-between text-left text-base font-semibold text-gray-900">
                                        {s.name}<span aria-hidden="true" className="text-xl font-normal text-gray-500">{mostrar ? '−' : '+'}</span>
                                    </button>
                                    {mostrar && (
                                        <ul className="pb-2">
                                            {s.links.map((l) => (
                                                <li key={l.view}>
                                                    <button type="button" onClick={() => ir(l.view)} aria-current={activeView === l.view ? 'page' : undefined}
                                                        className={cn('flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md px-3 text-left text-[15px]',
                                                            activeView === l.view ? 'bg-primary-100 font-semibold text-primary-700' : 'text-gray-700')}>
                                                        {l.name}
                                                        {l.badge ? <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-bold leading-5 text-amber-950">{l.badge}</span> : null}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            );
                        })}
                        {!visiveis.length && <p className="py-6 text-center text-sm text-gray-500">Nada encontrado para “{busca}”.</p>}
                    </div>

                    <div className="mt-5">
                        <p className="text-sm font-semibold text-gray-900">{usuario?.name}</p>
                        <p className="mb-3 text-xs text-gray-500">{usuario?.role}</p>
                        <ThemeSelector />
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <button type="button" onClick={onSincronizar} className="flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-gray-300 text-sm font-medium text-gray-700">
                                <IconRefresh className={cn('h-4 w-4', sincronizando && 'animate-spin')} /> Sincronizar
                            </button>
                            <button type="button" onClick={() => { setAberto(false); onSenha(); }} className="min-h-[44px] rounded-md border border-gray-300 text-sm font-medium text-gray-700">Alterar senha</button>
                        </div>
                        <button type="button" onClick={onSair} className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-red-200 text-sm font-medium text-red-600">
                            <IconLogout className="h-4 w-4" /> Sair do sistema
                        </button>
                    </div>
                </div>
            )}
        </div>,
        document.body,
    );
};
