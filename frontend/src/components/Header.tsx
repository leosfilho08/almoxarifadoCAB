import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { OrderStatus } from '../types';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { ChangePasswordModal } from './ChangePasswordModal';
import { NotificationBell } from './NotificationBell';
import logoWhite from '../logo-cab-white.png';
import logoColor from '../logo-cab.png';
import { CommandPalette, Comando } from './CommandPalette';
import { ThemeToggle, ThemeSelector } from './ThemeToggle';
import { useTheme } from '../context/ThemeContext';
import { cn } from './ui/cn';
import {
  IconHome, IconClipboard, IconBox, IconChart, IconBuilding, IconSettings, IconLogout, IconMenu, IconX,
  IconChevronDown, IconCart, IconCheck, IconTag, IconTruck, IconUsers, IconFile, IconMapPin, IconRefresh, IconSearch,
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
    const [paleta, setPaleta] = useState(false);
    const { isDark, toggle: alternarTema } = useTheme();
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
                    { name: 'Validades', view: 'validity', icon: <IconClipboard className="h-4 w-4" /> },
                    { name: 'Inventário (contagem)', view: 'inventory', icon: <IconCheck className="h-4 w-4" /> },
                    { name: 'Conferência de lista', view: 'conference-list', icon: <IconClipboard className="h-4 w-4" /> },
                    { name: 'Etiquetas', view: 'labels', icon: <IconTag className="h-4 w-4" /> },
                    { name: 'Fornecedores', view: 'suppliers', icon: <IconTruck className="h-4 w-4" /> },
                    { name: 'Setores solicitantes', view: 'sectors', icon: <IconBuilding className="h-4 w-4" /> },
                ],
            },
            {
                name: 'Patrimônio', icon: <IconBuilding className="h-4 w-4" />, links: [
                    { name: 'Bens patrimoniais', view: 'patrimony', icon: <IconBuilding className="h-4 w-4" /> },
                    { name: 'Relatórios de serviços', view: 'services', icon: <IconSettings className="h-4 w-4" /> },
                    { name: 'Fichas de setor', view: 'patrimony-fichas', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Empréstimos', view: 'patrimony-loans', icon: <IconRefresh className="h-4 w-4" /> },
                    { name: 'Termos de responsabilidade', view: 'patrimony-terms', icon: <IconFile className="h-4 w-4" /> },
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
        products: PERMISSIONS.PRODUCT_WRITE, validity: PERMISSIONS.ENTRY_WRITE, entries: PERMISSIONS.ENTRY_WRITE, 'notas-fiscais': PERMISSIONS.ENTRY_WRITE, 'purchase-orders': PERMISSIONS.ENTRY_WRITE, inventory: PERMISSIONS.INVENTORY_COUNT, 'conference-list': PERMISSIONS.INVENTORY_COUNT, labels: PERMISSIONS.LABEL_PRINT,
        services: PERMISSIONS.PATRIMONY_WRITE,
        suppliers: PERMISSIONS.SUPPLIER_WRITE, sectors: PERMISSIONS.SECTOR_WRITE, reports: PERMISSIONS.REPORT_READ,
        users: PERMISSIONS.USER_MANAGE, settings: PERMISSIONS.BACKUP_MANAGE, audit: PERMISSIONS.BACKUP_MANAGE,
        patrimony: PERMISSIONS.PATRIMONY_WRITE, 'patrimony-fichas': PERMISSIONS.PATRIMONY_WRITE,
        'patrimony-movements': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-inventory': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-maintenance': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-terms': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-loans': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-sectors': PERMISSIONS.PATRIMONY_WRITE,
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

    // Ctrl K (⌘ K no Mac) abre a paleta de comandos em qualquer tela
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaleta((v) => !v); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const comandos: Comando[] = useMemo(() => {
        const telas: Comando[] = navVisivel.flatMap((e) => (isGroup(e) ? e.links.map((l) => ({ ...l, grupo: e.name })) : [{ ...e, grupo: 'Geral' }]))
            .map((l) => ({ id: `ir-${l.view}`, titulo: l.name, grupo: l.grupo, icone: l.icon, executar: () => go(l.view) }));
        const acoes: Comando[] = [
            ...(permitido('purchase-requests') ? [{ id: 'acao-solicitar', titulo: 'Solicitar uma compra', grupo: 'Ações', icone: <IconCart className="h-4 w-4" />, executar: () => go('purchase-requests') }] : []),
            { id: 'acao-tema', titulo: isDark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro', grupo: 'Ações', icone: <IconSettings className="h-4 w-4" />, executar: alternarTema },
            { id: 'acao-sync', titulo: 'Sincronizar dados agora', grupo: 'Ações', icone: <IconRefresh className="h-4 w-4" />, executar: () => { void doSync(); } },
            { id: 'acao-senha', titulo: 'Alterar minha senha', grupo: 'Ações', icone: <IconUsers className="h-4 w-4" />, executar: () => setTrocandoSenha(true) },
            { id: 'acao-sair', titulo: 'Sair do sistema', grupo: 'Ações', icone: <IconLogout className="h-4 w-4" />, executar: logout },
        ];
        return [...telas, ...acoes];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [navVisivel, isDark, user]);

    const doSync = async () => { setSyncing(true); await refresh(); setSyncing(false); };

    const Badge = ({ n }: { n?: number }) => (n ? <span className="ml-1 min-w-5 rounded-full bg-amber-400 px-1.5 text-[10px] font-bold leading-5 text-amber-950 text-center">{n}</span> : null);
    const itemNav = (ativo: boolean) => cn('inline-flex items-center gap-1.5 rounded-md px-2.5 xl:px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap',
        ativo ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900');
    const botaoIcone = 'inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900';

    return (
        <header ref={navRef} className="sticky top-0 z-50 border-b border-gray-200 bg-white print:hidden">
            <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
                <div className="flex h-14 items-center justify-between gap-3">
                    <button className="flex items-center gap-2.5 shrink-0" onClick={() => go('home')} aria-label="Ir para o início">
                        <img src={logoColor} alt="Colégio Americano Batista" className="h-9 w-auto dark:hidden" />
                        <img src={logoWhite} alt="" aria-hidden="true" className="hidden h-9 w-auto dark:block" />
                        <span className="hidden sm:block text-sm font-bold tracking-tight text-gray-900">GAP</span>
                    </button>

                    {/* Navegação desktop */}
                    <nav className="hidden lg:flex items-center gap-0.5" aria-label="Principal">
                        {navVisivel.map((entry) => isGroup(entry) ? (
                            <div key={entry.name} className="relative">
                                <button onClick={() => setOpenGroup(openGroup === entry.name ? null : entry.name)} aria-expanded={openGroup === entry.name}
                                    className={itemNav(groupActive(entry) || openGroup === entry.name)}>
                                    {entry.name}
                                    <IconChevronDown className={cn('h-3.5 w-3.5 text-gray-400 transition-transform', openGroup === entry.name && 'rotate-180')} />
                                </button>
                                {openGroup === entry.name && (
                                    <div className="absolute left-0 mt-1.5 w-64 rounded-lg border border-gray-200 bg-white p-1 shadow-lg animate-slide-up">
                                        {entry.links.map((l) => (
                                            <button key={l.view} onClick={() => go(l.view)}
                                                className={cn('flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm',
                                                    activeView === l.view ? 'bg-gray-100 font-semibold text-gray-900' : 'text-gray-700 hover:bg-gray-100')}>
                                                <span className="text-gray-400">{l.icon}</span>{l.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <button key={entry.view} onClick={() => go(entry.view)}
                                className={cn(itemNav(activeView === entry.view),
                                    entry.view === 'new-order' && activeView !== 'new-order' && 'bg-primary-600 text-white hover:bg-primary-700 hover:text-white')}>
                                {entry.name}<Badge n={entry.badge} />
                            </button>
                        ))}
                    </nav>

                    <div className="flex items-center gap-1">
                        <button onClick={() => setPaleta(true)} aria-label="Buscar telas e ações (Ctrl K)" title="Buscar telas e ações (Ctrl K)"
                            className="hidden xl:flex h-9 w-60 items-center gap-2 rounded-md border border-gray-300 bg-gray-50 px-2.5 text-left text-sm text-gray-500 hover:border-gray-400">
                            <IconSearch className="h-4 w-4 shrink-0" /><span className="flex-1 truncate">Buscar telas e ações</span><span className="kbd">Ctrl K</span>
                        </button>
                        <button onClick={() => setPaleta(true)} aria-label="Buscar telas e ações" className={cn(botaoIcone, 'xl:hidden')}><IconSearch className="h-[18px] w-[18px]" /></button>
                        <button onClick={doSync} title={lastSync ? `Atualizado às ${lastSync.toLocaleTimeString('pt-BR')} — clique para sincronizar` : 'Sincronizar'}
                            aria-label="Sincronizar" className={cn(botaoIcone, 'hidden sm:inline-flex')}>
                            <IconRefresh className={cn('h-[18px] w-[18px]', syncing && 'animate-spin')} />
                        </button>
                        <NotificationBell onNavigate={go} />
                        <ThemeToggle />
                        <div className="relative hidden lg:block">
                            <button onClick={() => setUserMenu(!userMenu)} aria-expanded={userMenu} className="ml-1 flex items-center gap-2 rounded-md py-1 pl-1 pr-2 text-gray-800 hover:bg-gray-100">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-800">{user?.name?.charAt(0).toUpperCase()}</span>
                                <span className="hidden min-[1480px]:block text-left leading-tight">
                                    <span className="block max-w-[140px] truncate text-sm font-medium">{user?.name}</span>
                                    <span className="block text-[11px] text-gray-500">{user?.role}</span>
                                </span>
                                <IconChevronDown className="h-3.5 w-3.5 text-gray-400" />
                            </button>
                            {userMenu && (
                                <div className="absolute right-0 mt-1.5 w-64 rounded-lg border border-gray-200 bg-white p-3 shadow-lg animate-slide-up">
                                    <button onClick={() => { setTrocandoSenha(true); }} className="mb-3 w-full rounded-md px-2 py-1.5 text-left text-sm font-medium text-gray-700 hover:bg-gray-100">Alterar minha senha</button>
                                    <p className="mb-2 text-xs font-medium text-gray-500">Aparência</p>
                                    <ThemeSelector />
                                    <button onClick={logout} className="mt-3 flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">
                                        <IconLogout className="h-4 w-4" /> Sair do sistema
                                    </button>
                                </div>
                            )}
                        </div>
                        <button onClick={() => setMobileOpen(!mobileOpen)} className={cn(botaoIcone, 'lg:hidden h-10 w-10')} aria-label="Menu" aria-expanded={mobileOpen}>
                            {mobileOpen ? <IconX /> : <IconMenu />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Menu mobile */}
            {mobileOpen && (
                <div className="lg:hidden max-h-[calc(100vh-3.5rem)] overflow-y-auto border-t border-gray-200 bg-white px-3 pb-4 pt-2 animate-slide-up">
                    {navVisivel.map((entry) => isGroup(entry) ? (
                        <div key={entry.name} className="mt-3">
                            <p className="px-3 pb-1 text-xs font-medium text-gray-500">{entry.name}</p>
                            <div className="grid grid-cols-2 gap-1">
                                {entry.links.map((l) => (
                                    <button key={l.view} onClick={() => go(l.view)} className={cn('flex items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm',
                                        activeView === l.view ? 'bg-gray-100 font-semibold text-gray-900' : 'text-gray-700 hover:bg-gray-100')}><span className="text-gray-400">{l.icon}</span>{l.name}</button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <button key={entry.view} onClick={() => go(entry.view)} className={cn('flex w-full items-center gap-2 rounded-md px-3 py-3 text-left text-base font-medium',
                            activeView === entry.view ? 'bg-gray-100 text-gray-900' : 'text-gray-800 hover:bg-gray-100')}>
                            <span className="text-gray-400">{entry.icon}</span>{entry.name}<Badge n={entry.badge} />
                        </button>
                    ))}
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <div className="mb-3 flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 font-semibold text-primary-800">{user?.name?.charAt(0).toUpperCase()}</span>
                            <div><p className="font-semibold text-gray-900">{user?.name}</p><p className="text-xs text-gray-500">{user?.role}</p></div>
                        </div>
                        <ThemeSelector />
                        <button onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-red-200 px-3 py-2.5 text-sm font-medium text-red-600">
                            <IconLogout className="h-4 w-4" /> Sair do sistema
                        </button>
                    </div>
                </div>
            )}
            <CommandPalette aberta={paleta} aoFechar={() => setPaleta(false)} comandos={comandos} />
            <ChangePasswordModal isOpen={trocandoSenha} onClose={() => setTrocandoSenha(false)} />
        </header>
    );
};

export default Header;
