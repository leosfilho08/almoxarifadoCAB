import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Role, OrderStatus } from '../types';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { ChangePasswordModal } from './ChangePasswordModal';
import { NotificationBell } from './NotificationBell';
import logoWhite from '../logo-cab-white.png';
import { ThemeToggle, ThemeSelector } from './ThemeToggle';
import { cn } from './ui/cn';
import {
    IconHome, IconClipboard, IconBox, IconChart, IconBuilding, IconSettings, IconLogout, IconMenu, IconX,
    IconChevronDown, IconCart, IconCheck, IconTag, IconTruck, IconUsers, IconFile, IconMapPin, IconRefresh,
} from './ui/Icons';

interface HeaderProps { activeView: string; setActiveView: (view: string) => void; }

type NavLink = { name: string; view: string; icon?: React.ReactNode; badge?: number };
type NavGroup = { name: string; icon: React.ReactNode; links: NavLink[] };
type NavEntry = NavLink | NavGroup;
const isGroup = (e: NavEntry): e is NavGroup => (e as NavGroup).links !== undefined;

const Header: React.FC<HeaderProps> = ({ activeView, setActiveView }) => {
    const { user, logout } = useAuth();
    const { orders, refresh, lastSync } = useData();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [openGroup, setOpenGroup] = useState<string | null>(null);
    const [userMenu, setUserMenu] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const navRef = useRef<HTMLDivElement>(null);

    const pode = (p: any) => hasPermission(user as any, p);
    const [trocandoSenha, setTrocandoSenha] = useState(false);
    // Menu montado pelas PERMISSÕES do usuário (o servidor valida de novo em cada rota)
    const isAdmin = pode(PERMISSIONS.ORDER_READ_ALL) || pode(PERMISSIONS.PRODUCT_WRITE) || pode(PERMISSIONS.REPORT_READ);
    // Quem responde por setores de patrimônio ganha o atalho "Meus bens" (quem gerencia o patrimônio usa o menu Patrimônio)
    const temSetoresDePatrimonio = ((user as any)?.patrimonySectors?.length || 0) > 0 && !pode(PERMISSIONS.PATRIMONY_WRITE);
    const pending = useMemo(() => orders.filter((o) => o.status === OrderStatus.Pending).length, [orders]);

    const nav: NavEntry[] = isAdmin
        ? [
            { name: 'Início', view: 'home', icon: <IconHome className="h-4 w-4" /> },
            { name: 'Pedidos', view: 'orders', icon: <IconClipboard className="h-4 w-4" />, badge: pending },
            { name: 'Formulário', view: 'request-form', icon: <IconFile className="h-4 w-4" /> },
            {
                name: 'Almoxarifado', icon: <IconBox className="h-4 w-4" />, links: [
                    { name: 'Produtos e estoque', view: 'products', icon: <IconBox className="h-4 w-4" /> },
                    { name: 'Solicitações de compra', view: 'purchase-requests', icon: <IconCart className="h-4 w-4" /> },
                    { name: 'Pedidos de compra', view: 'purchase-orders', icon: <IconCart className="h-4 w-4" /> },
                    { name: 'Notas da Receita', view: 'notas-fiscais', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Entradas (Notas fiscais)', view: 'entries', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Inventário (contagem)', view: 'inventory', icon: <IconCheck className="h-4 w-4" /> },
                    { name: 'Etiquetas', view: 'labels', icon: <IconTag className="h-4 w-4" /> },
                    { name: 'Fornecedores', view: 'suppliers', icon: <IconTruck className="h-4 w-4" /> },
                    { name: 'Setores solicitantes', view: 'sectors', icon: <IconBuilding className="h-4 w-4" /> },
                ],
            },
            {
                name: 'Patrimônio', icon: <IconBuilding className="h-4 w-4" />, links: [
                    { name: 'Bens patrimoniais', view: 'patrimony', icon: <IconBuilding className="h-4 w-4" /> },
                    { name: 'Fichas de setor', view: 'patrimony-fichas', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Movimentações', view: 'patrimony-movements', icon: <IconRefresh className="h-4 w-4" /> },
                    { name: 'Inventário por sala', view: 'patrimony-inventory', icon: <IconCheck className="h-4 w-4" /> },
                    { name: 'Manutenção', view: 'patrimony-maintenance', icon: <IconSettings className="h-4 w-4" /> },
                    { name: 'Setores', view: 'patrimony-sectors', icon: <IconBuilding className="h-4 w-4" /> },
                    { name: 'Locais', view: 'patrimony-locations', icon: <IconMapPin className="h-4 w-4" /> },
                    { name: 'Responsáveis', view: 'patrimony-responsibles', icon: <IconUsers className="h-4 w-4" /> },
                ],
            },
            ...(temSetoresDePatrimonio ? [{ name: 'Meus bens', view: 'my-assets', icon: <IconBuilding className="h-4 w-4" /> }] : []),
            { name: 'Relatórios', view: 'reports', icon: <IconChart className="h-4 w-4" /> },
            {
                name: 'Administração', icon: <IconSettings className="h-4 w-4" />, links: [
                    { name: 'Usuários', view: 'users', icon: <IconUsers className="h-4 w-4" /> },
                    { name: 'Backup e configurações', view: 'settings', icon: <IconSettings className="h-4 w-4" /> },
                    { name: 'Auditoria', view: 'audit', icon: <IconFile className="h-4 w-4" /> },
                ],
            },
        ]
        : [
            { name: 'Início', view: 'home', icon: <IconHome className="h-4 w-4" /> },
            { name: 'Novo pedido', view: 'new-order', icon: <IconCart className="h-4 w-4" /> },
            { name: 'Meus pedidos', view: 'orders', icon: <IconClipboard className="h-4 w-4" />, badge: pending },
            { name: 'Solicitar compra', view: 'purchase-requests', icon: <IconCart className="h-4 w-4" /> },
            { name: 'Formulário de pedido', view: 'request-form', icon: <IconFile className="h-4 w-4" /> },
            { name: 'Produtos', view: 'products', icon: <IconBox className="h-4 w-4" /> },
            ...(temSetoresDePatrimonio ? [{ name: 'Meus bens', view: 'my-assets', icon: <IconBuilding className="h-4 w-4" /> }] : []),
        ];

    const PERM_POR_VIEW: Record<string, string> = {
        products: PERMISSIONS.PRODUCT_WRITE, entries: PERMISSIONS.ENTRY_WRITE, 'notas-fiscais': PERMISSIONS.ENTRY_WRITE, 'purchase-orders': PERMISSIONS.ENTRY_WRITE, inventory: PERMISSIONS.INVENTORY_COUNT, labels: PERMISSIONS.LABEL_PRINT,
        suppliers: PERMISSIONS.SUPPLIER_WRITE, sectors: PERMISSIONS.SECTOR_WRITE, reports: PERMISSIONS.REPORT_READ,
        users: PERMISSIONS.USER_MANAGE, settings: PERMISSIONS.BACKUP_MANAGE, audit: PERMISSIONS.BACKUP_MANAGE,
        patrimony: PERMISSIONS.PATRIMONY_WRITE, 'patrimony-fichas': PERMISSIONS.PATRIMONY_WRITE,
        'patrimony-movements': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-inventory': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-maintenance': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-sectors': PERMISSIONS.PATRIMONY_WRITE,
        'patrimony-locations': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-responsibles': PERMISSIONS.PATRIMONY_WRITE,
        'new-order': PERMISSIONS.ORDER_CREATE, 'purchase-requests': PERMISSIONS.ORDER_CREATE,
    };
    const permitido = (view?: string) => !view || !PERM_POR_VIEW[view] || pode(PERM_POR_VIEW[view] as any);
    const navVisivel = nav
        .map((e) => (isGroup(e) ? { ...e, links: e.links.filter((l) => permitido(l.view)) } : e))
        .filter((e) => (isGroup(e) ? e.links.length > 0 : permitido(e.view)));

    useEffect(() => {
        const onDown = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) { setOpenGroup(null); setUserMenu(false); }
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, []);

    const go = (view: string) => { setActiveView(view); setMobileOpen(false); setOpenGroup(null); setUserMenu(false); window.scrollTo({ top: 0 }); };
    const groupActive = (g: NavGroup) => g.links.some((l) => l.view === activeView);

    const doSync = async () => { setSyncing(true); await refresh(); setSyncing(false); };

    const Badge = ({ n }: { n?: number }) => (n ? <span className="ml-1 min-w-5 rounded-full bg-amber-400 px-1.5 text-[10px] font-black leading-5 text-amber-950 text-center">{n}</span> : null);

    return (
        <header ref={navRef} className="sticky top-0 z-50 glass-blur bg-gradient-to-r from-primary-900/90 via-primary-800/90 to-primary-700/85 dark:from-ink-950/85 dark:via-ink-900/85 dark:to-ink-900/80 border-b border-white/10 shadow-[0_10px_30px_-14px_rgb(0,0,0,.55)] print:hidden">
            <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
                <div className="flex h-16 items-center justify-between gap-3">
                    <button className="flex items-center gap-3 shrink-0" onClick={() => go('home')} aria-label="Ir para o início">
                        <img src={logoWhite} alt="Colégio Americano Batista" className="h-10 w-auto" />
                        <span className="hidden sm:flex lg:hidden 2xl:flex flex-col leading-none text-left">
                            <span className="text-lg font-black tracking-tight text-white">GAP <span className="text-primary-200 dark:text-primary-400">CAB</span></span>
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-white/60">Almoxarifado · Patrimônio</span>
                        </span>
                    </button>

                    {/* Navegação desktop */}
                    <nav className="hidden lg:flex items-center gap-1">
                        {navVisivel.map((entry) => isGroup(entry) ? (
                            <div key={entry.name} className="relative">
                                <button onClick={() => setOpenGroup(openGroup === entry.name ? null : entry.name)} aria-expanded={openGroup === entry.name}
                                    className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap',
                                        groupActive(entry) || openGroup === entry.name ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white')}>
                                    {entry.icon}{entry.name}
                                    <IconChevronDown className={cn('h-4 w-4 transition-transform', openGroup === entry.name && 'rotate-180')} />
                                </button>
                                {openGroup === entry.name && (
                                    <div className="absolute left-0 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl animate-slide-up">
                                        {entry.links.map((l) => (
                                            <button key={l.view} onClick={() => go(l.view)}
                                                className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm',
                                                    activeView === l.view ? 'bg-primary-50 font-semibold text-primary-700' : 'text-gray-700 hover:bg-gray-100')}>
                                                <span className="text-gray-400">{l.icon}</span>{l.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <button key={entry.view} onClick={() => go(entry.view)}
                                className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap',
                                    activeView === entry.view ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white',
                                    entry.view === 'new-order' && activeView !== 'new-order' && 'bg-white text-primary-800 hover:bg-primary-50 hover:text-primary-900 dark:bg-primary-600 dark:text-white')}>
                                {entry.icon}{entry.name}<Badge n={entry.badge} />
                            </button>
                        ))}
                    </nav>

                    <div className="flex items-center gap-1">
                        <button onClick={doSync} title={lastSync ? `Atualizado às ${lastSync.toLocaleTimeString('pt-BR')} — clique para sincronizar` : 'Sincronizar'}
                            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white">
                            <IconRefresh className={cn('h-5 w-5', syncing && 'animate-spin')} />
                        </button>
                        <NotificationBell onNavigate={go} />
                        <ThemeToggle />
                        <div className="relative hidden lg:block">
                            <button onClick={() => setUserMenu(!userMenu)} className="ml-1 flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-white hover:bg-white/10">
                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 font-bold">{user?.name?.charAt(0).toUpperCase()}</span>
                                <span className="hidden xl:block text-left leading-tight">
                                    <span className="block max-w-[140px] truncate text-sm font-semibold">{user?.name}</span>
                                    <span className="block text-[10px] font-bold uppercase tracking-widest text-white/60">{user?.role}</span>
                                </span>
                                <IconChevronDown className="h-4 w-4 text-white/70" />
                            </button>
                            {userMenu && (
                                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-xl animate-slide-up">
                                    <button onClick={() => { setTrocandoSenha(true); }} className="mb-3 w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-gray-700 hover:bg-gray-100">Alterar minha senha</button>
                                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">Aparência</p>
                                    <ThemeSelector />
                                    <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
                                        <IconLogout className="h-4 w-4" /> Sair do sistema
                                    </button>
                                </div>
                            )}
                        </div>
                        <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10" aria-label="Menu">
                            {mobileOpen ? <IconX /> : <IconMenu />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Menu mobile */}
            {mobileOpen && (
                <div className="lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-white/10 bg-primary-900 dark:bg-ink-950 px-3 pb-4 pt-2 animate-slide-up">
                    {navVisivel.map((entry) => isGroup(entry) ? (
                        <div key={entry.name} className="mt-3">
                            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/50">{entry.name}</p>
                            <div className="grid grid-cols-2 gap-1">
                                {entry.links.map((l) => (
                                    <button key={l.view} onClick={() => go(l.view)} className={cn('flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium',
                                        activeView === l.view ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10')}>{l.icon}{l.name}</button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <button key={entry.view} onClick={() => go(entry.view)} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-base font-semibold',
                            activeView === entry.view ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10')}>
                            {entry.icon}{entry.name}<Badge n={entry.badge} />
                        </button>
                    ))}
                    <div className="mt-4 rounded-xl bg-white p-3">
                        <div className="mb-3 flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-700">{user?.name?.charAt(0).toUpperCase()}</span>
                            <div><p className="font-semibold text-gray-900">{user?.name}</p><p className="text-xs text-gray-500">{user?.role}</p></div>
                        </div>
                        <ThemeSelector />
                        <button onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-3 py-2.5 text-sm font-semibold text-red-600">
                            <IconLogout className="h-4 w-4" /> Sair do sistema
                        </button>
                    </div>
                </div>
            )}
        <ChangePasswordModal isOpen={trocandoSenha} onClose={() => setTrocandoSenha(false)} />
            </header>
    );
};

export default Header;
