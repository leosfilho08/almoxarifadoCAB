import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import logoWhite from '../logo-cab-white.png';
import { ThemeToggle, ThemeSelector } from './ThemeToggle';
import { cn } from './ui/cn';
import { IconLogout, IconMenu, IconX, IconChevronDown, IconRefresh } from './ui/Icons';
import { NavGroup, isGroup, useNavigation } from './navigation';
import { ChangePasswordModal } from './ChangePasswordModal';

interface HeaderProps { activeView: string; setActiveView: (view: string) => void; }

// Cor do número fixa (text-[#451a03]): o ajuste automático do tema escuro clareava "text-amber-950" e o número sumia no fundo amarelo
const Badge = ({ n, className }: { n?: number; className?: string }) => (n
    ? <span className={cn('ml-1 min-w-5 rounded-full bg-amber-400 px-1.5 text-[10px] font-black leading-5 text-[#451a03] text-center', className)} aria-label={`${n} pendente${n === 1 ? '' : 's'}`}>{n}</span>
    : null);

const Header: React.FC<HeaderProps> = ({ activeView, setActiveView }) => {
    const { user, logout } = useAuth();
    const { refresh, lastSync } = useData();
    const { isAdmin, pending, navVisivel, bottomNav, hasBottomNav } = useNavigation();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [openGroup, setOpenGroup] = useState<string | null>(null);
    const [userMenu, setUserMenu] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [trocandoSenha, setTrocandoSenha] = useState(false);
    const navRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onDown = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) { setOpenGroup(null); setUserMenu(false); }
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpenGroup(null); setUserMenu(false); setMobileOpen(false); } };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
    }, []);

    const go = (view: string) => { setActiveView(view); setMobileOpen(false); setOpenGroup(null); setUserMenu(false); window.scrollTo({ top: 0 }); };
    const groupActive = (g: NavGroup) => g.links.some((l) => l.view === activeView);

    const doSync = async () => { setSyncing(true); await refresh(); setSyncing(false); };
    const syncTitle = lastSync ? `Atualizado às ${lastSync.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Sincronizar';

    return (
        <>
            <header ref={navRef} className="sticky top-0 z-50 bg-primary-800 dark:bg-ink-900 border-b border-primary-900 dark:border-white/10 shadow-md print:hidden">
                <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
                    <div className="flex h-16 items-center justify-between gap-3">
                        <button className="flex items-center gap-3 shrink-0" onClick={() => go('home')} aria-label="Ir para o início">
                            <img src={logoWhite} alt="Colégio Americano Batista" className="h-10 w-auto" />
                            <span className="hidden sm:flex lg:hidden 2xl:flex flex-col leading-none text-left">
                                <span className="text-lg font-black tracking-tight text-white">GAP <span className="text-primary-200 dark:text-primary-400">CAB</span></span>
                                <span className="text-[10px] font-semibold uppercase tracking-widest text-white/80">Almoxarifado · Patrimônio</span>
                            </span>
                        </button>

                        {/* Navegação desktop */}
                        <nav className="hidden lg:flex items-center gap-1" aria-label="Menu principal">
                            {navVisivel.map((entry) => isGroup(entry) ? (
                                <div key={entry.name} className="relative">
                                    <button onClick={() => setOpenGroup(openGroup === entry.name ? null : entry.name)} aria-expanded={openGroup === entry.name} aria-haspopup="menu"
                                        className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap',
                                            groupActive(entry) || openGroup === entry.name ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10 hover:text-white')}>
                                        {entry.icon}{entry.name}
                                        <IconChevronDown className={cn('h-4 w-4 transition-transform', openGroup === entry.name && 'rotate-180')} />
                                    </button>
                                    {openGroup === entry.name && (
                                        <div className="absolute left-0 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl animate-slide-up" role="menu">
                                            {entry.links.map((l) => (
                                                <button key={l.view} onClick={() => go(l.view)} role="menuitem" aria-current={activeView === l.view ? 'page' : undefined}
                                                    className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm',
                                                        activeView === l.view ? 'bg-primary-50 font-semibold text-primary-700' : 'text-gray-700 hover:bg-gray-100')}>
                                                    <span className="text-gray-500">{l.icon}</span>{l.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <button key={entry.view} onClick={() => go(entry.view)} aria-current={activeView === entry.view ? 'page' : undefined}
                                    className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap',
                                        activeView === entry.view ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10 hover:text-white',
                                        entry.view === 'new-order' && activeView !== 'new-order' && 'bg-white text-primary-800 hover:bg-primary-50 hover:text-primary-900 dark:bg-primary-600 dark:text-white')}>
                                    {entry.icon}{entry.name}<Badge n={entry.badge} />
                                </button>
                            ))}
                        </nav>

                        <div className="flex items-center gap-1">
                            <button onClick={doSync} title={`${syncTitle} — clique para sincronizar`} aria-label="Sincronizar dados"
                                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white">
                                <IconRefresh className={cn('h-5 w-5', syncing && 'animate-spin')} />
                            </button>
                            <ThemeToggle />
                            <div className="relative hidden lg:block">
                                <button onClick={() => setUserMenu(!userMenu)} aria-expanded={userMenu} aria-haspopup="menu" className="ml-1 flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-white hover:bg-white/10">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 font-bold">{user?.name?.charAt(0).toUpperCase()}</span>
                                    <span className="hidden xl:block text-left leading-tight">
                                        <span className="block max-w-[140px] truncate text-sm font-semibold">{user?.name}</span>
                                        <span className="block text-[10px] font-bold uppercase tracking-widest text-white/80">{user?.role}</span>
                                    </span>
                                    <IconChevronDown className="h-4 w-4 text-white/80" />
                                </button>
                                {userMenu && (
                                    <div className="absolute right-0 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-xl animate-slide-up">
                                        <button onClick={() => { setUserMenu(false); setTrocandoSenha(true); }} className="mb-3 w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-gray-700 hover:bg-gray-100">Alterar minha senha</button>
                                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">Aparência</p>
                                        <ThemeSelector />
                                        <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
                                            <IconLogout className="h-4 w-4" /> Sair do sistema
                                        </button>
                                    </div>
                                )}
                            </div>
                            <button onClick={() => setMobileOpen(!mobileOpen)} className="relative lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10"
                                aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={mobileOpen}>
                                {mobileOpen ? <IconX /> : <IconMenu />}
                                {/* Pendentes visíveis também no celular (no solicitante a contagem fica na barra inferior) */}
                                {!mobileOpen && isAdmin && pending > 0 && <Badge n={pending} className="absolute -right-0.5 -top-0.5 ml-0" />}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Menu mobile */}
                {mobileOpen && (
                    <div className="lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-white/10 bg-primary-900 dark:bg-ink-950 px-3 pb-4 pt-2 animate-slide-up">
                        {!hasBottomNav && navVisivel.map((entry) => isGroup(entry) ? (
                            <div key={entry.name} className="mt-3">
                                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/70">{entry.name}</p>
                                <div className="grid grid-cols-2 gap-1">
                                    {entry.links.map((l) => (
                                        <button key={l.view} onClick={() => go(l.view)} aria-current={activeView === l.view ? 'page' : undefined}
                                            className={cn('flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium',
                                                activeView === l.view ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10')}>{l.icon}{l.name}</button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <button key={entry.view} onClick={() => go(entry.view)} aria-current={activeView === entry.view ? 'page' : undefined}
                                className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-base font-semibold',
                                    activeView === entry.view ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10')}>
                                {entry.icon}{entry.name}<Badge n={entry.badge} />
                            </button>
                        ))}
                        <div className="mt-4 rounded-xl bg-white p-3">
                            <div className="mb-3 flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-700">{user?.name?.charAt(0).toUpperCase()}</span>
                                <div className="min-w-0 flex-1"><p className="truncate font-semibold text-gray-900">{user?.name}</p><p className="text-xs text-gray-600">{user?.role}</p></div>
                                <button onClick={doSync} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs font-semibold text-gray-700" aria-label="Sincronizar dados">
                                    <IconRefresh className={cn('h-4 w-4', syncing && 'animate-spin')} /> {syncTitle}
                                </button>
                            </div>
                            <ThemeSelector />
                            <button onClick={() => { setMobileOpen(false); setTrocandoSenha(true); }} className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-semibold text-gray-700">Alterar minha senha</button>
                            <button onClick={logout} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-3 py-2.5 text-sm font-semibold text-red-600">
                                <IconLogout className="h-4 w-4" /> Sair do sistema
                            </button>
                        </div>
                    </div>
                )}
            </header>
            <ChangePasswordModal isOpen={trocandoSenha} onClose={() => setTrocandoSenha(false)} />

            {/* Barra inferior (celular) do solicitante: Início, Novo pedido e Meus pedidos sempre à mão */}
            {hasBottomNav && (
                <nav aria-label="Navegação principal" className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_12px_rgba(0,0,0,0.06)] print:hidden">
                    <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${bottomNav.length}, minmax(0, 1fr))` }}>
                        {bottomNav.map((l) => (
                            <button key={l.view} onClick={() => go(l.view)} aria-current={activeView === l.view ? 'page' : undefined}
                                className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold',
                                    activeView === l.view ? 'text-primary-700' : 'text-gray-600')}>
                                <span className="relative [&>svg]:h-6 [&>svg]:w-6">
                                    {l.icon}
                                    {!!l.badge && <Badge n={l.badge} className="absolute -right-3 -top-1.5 ml-0" />}
                                </span>
                                {l.name}
                            </button>
                        ))}
                    </div>
                </nav>
            )}
        </>
    );
};

export default Header;
