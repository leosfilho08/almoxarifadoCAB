import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Button } from './ui/Button';
import { Role } from '../types';
import logoCAB from '../logo-cab.png';

interface HeaderProps {
    activeView: string;
    setActiveView: (view: string) => void;
}

// ── SVG Icons ──
const HomeIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
);
const OrdersIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
);
const ProductsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
);
const NewOrderIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
    </svg>
);
const EntryIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
);
const PatrimonyIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
);
const SectorsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
    </svg>
);
const LocationIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
);
const PeopleIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
);
const MovementIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
    </svg>
);
const LabelsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
    </svg>
);
const SuppliersIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
    </svg>
);
const UsersIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
);
const ReportsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
);
const SettingsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
);
const NotificationsIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
);
const AuditLogIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
);
const LogoutIcon = () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
);

type NavItem = { name: string; view: string; icon: React.ReactNode; roles?: Role[] };

const Header: React.FC<HeaderProps> = ({ activeView, setActiveView }) => {
    const { user, logout } = useAuth();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const isAdmin = user?.role === Role.Admin;
    const isOperator = user?.role === Role.Operator;

    const mainLinks: NavItem[] = [
        { name: 'Dashboard', view: 'home', icon: <HomeIcon /> },
        { name: 'Pedidos', view: 'orders', icon: <OrdersIcon /> },
        { name: 'Produtos', view: 'products', icon: <ProductsIcon /> },
    ];

    const operatorLinks: NavItem[] = [
        { name: 'Novo Pedido', view: 'new-order', icon: <NewOrderIcon />, roles: [Role.Operator] },
        { name: 'Patrimônios', view: 'patrimony', icon: <PatrimonyIcon />, roles: [Role.Operator] },
    ];

    const managementLinks: NavItem[] = [
        { name: 'Entradas', view: 'entries', icon: <EntryIcon /> },
        { name: 'Fornecedores', view: 'suppliers', icon: <SuppliersIcon /> },
        { name: 'Setores (Almoxarifado)', view: 'sectors', icon: <SectorsIcon /> },
    ];

    const patrimonyLinks: NavItem[] = [
        { name: 'Patrimônios', view: 'patrimony', icon: <PatrimonyIcon /> },
        { name: 'Setores (Patrimônio)', view: 'patrimony-sectors', icon: <SectorsIcon /> },
        { name: 'Localizações', view: 'patrimony-locations', icon: <LocationIcon /> },
        { name: 'Responsáveis', view: 'patrimony-responsibles', icon: <PeopleIcon /> },
        { name: 'Movimentações', view: 'patrimony-movements', icon: <MovementIcon /> },
        { name: 'Etiquetas', view: 'labels', icon: <LabelsIcon /> },
    ];

    const systemLinks: NavItem[] = [
        { name: 'Usuários', view: 'users', icon: <UsersIcon /> },
        { name: 'Relatórios', view: 'reports', icon: <ReportsIcon /> },
        { name: 'Notificações', view: 'notification-settings', icon: <NotificationsIcon /> },
        { name: 'Log de Auditoria', view: 'audit-log', icon: <AuditLogIcon /> },
        { name: 'Configurações', view: 'settings', icon: <SettingsIcon /> },
    ];

    const handleNavClick = (view: string) => {
        setActiveView(view);
        setIsMobileMenuOpen(false);
    };

    const isActive = (view: string) => activeView === view;

    const NavButton: React.FC<{ item: NavItem }> = ({ item }) => (
        <button
            onClick={() => handleNavClick(item.view)}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-[13px] font-medium transition-all duration-200 ${
                isActive(item.view)
                    ? 'bg-apple-blue/10 text-apple-blue'
                    : 'text-apple-text hover:bg-apple-hover'
            }`}
        >
            <span className={isActive(item.view) ? 'text-apple-blue' : 'text-apple-tertiary'}>{item.icon}</span>
            {item.name}
        </button>
    );

    const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
        <div className="px-3 pt-5 pb-1.5">
            <p className="text-[11px] font-semibold text-apple-tertiary uppercase tracking-wider">{title}</p>
        </div>
    );

    // ── Desktop Sidebar ──
    const SidebarContent = () => (
        <div className="flex flex-col h-full">
            {/* Logo */}
            <div className="px-4 pt-5 pb-4 flex items-center gap-3 cursor-pointer group" onClick={() => handleNavClick('home')}>
                <div className="w-9 h-9 rounded-[10px] bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-200 overflow-hidden">
                    <img src={logoCAB} alt="Logo CAB" className="w-7 h-7 object-contain" />
                </div>
                <div>
                    <p className="text-[15px] font-semibold text-apple-text leading-tight">GAP CAB</p>
                    <p className="text-[11px] text-apple-tertiary leading-tight">Almoxarifado</p>
                </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 overflow-y-auto px-3 custom-scrollbar">
                {/* Principal */}
                <SectionTitle title="Principal" />
                <div className="space-y-0.5">
                    {mainLinks.map(link => <NavButton key={link.view} item={link} />)}
                    {isOperator && operatorLinks.map(link => <NavButton key={link.view} item={link} />)}
                </div>

                {/* Gestão */}
                {isAdmin && (
                    <>
                        <SectionTitle title="Gestão" />
                        <div className="space-y-0.5">
                            {managementLinks.map(link => <NavButton key={link.view} item={link} />)}
                        </div>
                    </>
                )}

                {/* Patrimônio */}
                {isAdmin && (
                    <>
                        <SectionTitle title="Patrimônio" />
                        <div className="space-y-0.5">
                            {patrimonyLinks.map(link => <NavButton key={link.view} item={link} />)}
                        </div>
                    </>
                )}

                {/* Sistema */}
                {isAdmin && (
                    <>
                        <SectionTitle title="Sistema" />
                        <div className="space-y-0.5">
                            {systemLinks.map(link => <NavButton key={link.view} item={link} />)}
                        </div>
                    </>
                )}
            </nav>

            {/* User Footer */}
            <div className="px-3 py-4 border-t border-apple-separator/50 mt-auto">
                <div className="flex items-center gap-3 px-2 mb-3">
                    <div className="w-8 h-8 rounded-full bg-apple-blue/10 flex items-center justify-center text-apple-blue text-[13px] font-semibold flex-shrink-0">
                        {user?.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                        <p className="text-[13px] font-medium text-apple-text truncate">{user?.name}</p>
                        <p className="text-[11px] text-apple-tertiary capitalize">{user?.role}</p>
                    </div>
                </div>
                <button
                    onClick={logout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium text-apple-red hover:bg-apple-red/8 transition-all duration-200"
                >
                    <LogoutIcon />
                    Sair
                </button>
            </div>
        </div>
    );

    return (
        <>
            {/* ── Desktop Sidebar ── */}
            <aside className="hidden lg:flex flex-col w-[260px] h-screen bg-white/80 backdrop-blur-xl border-r border-apple-separator/60 fixed left-0 top-0 z-40">
                <SidebarContent />
            </aside>

            {/* ── Mobile Top Bar ── */}
            <header className="lg:hidden fixed top-0 left-0 right-0 z-50 h-14 bg-white/80 backdrop-blur-xl border-b border-apple-separator/60 flex items-center justify-between px-4">
                <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => handleNavClick('home')}>
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center overflow-hidden">
                        <img src={logoCAB} alt="Logo CAB" className="w-6 h-6 object-contain" />
                    </div>
                    <span className="text-[15px] font-semibold text-apple-text">GAP CAB</span>
                </div>
                <button
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="p-2 rounded-[10px] hover:bg-apple-hover text-apple-secondary transition-all duration-200"
                >
                    {isMobileMenuOpen ? (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    ) : (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    )}
                </button>
            </header>

            {/* ── Mobile Menu Overlay ── */}
            {isMobileMenuOpen && (
                <>
                    <div className="lg:hidden fixed inset-0 z-40 bg-black/20 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
                    <aside className="lg:hidden fixed left-0 top-0 bottom-0 z-50 w-[280px] bg-white shadow-2xl animate-slide-in-left overflow-y-auto">
                        <SidebarContent />
                    </aside>
                </>
            )}
        </>
    );
};

export default Header;