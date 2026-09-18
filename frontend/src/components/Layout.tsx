import React from 'react';
import Header from './Header';

interface LayoutProps { children: React.ReactNode; activeView: string; setActiveView: (view: string) => void; }

const Layout: React.FC<LayoutProps> = ({ children, activeView, setActiveView }) => (
    <div className="min-h-screen bg-app">
        <Header activeView={activeView} setActiveView={setActiveView} />
        <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="py-6 text-center text-xs text-gray-400 print:hidden">GAP · Colégio Americano Batista — Gestão de Almoxarifado e Patrimônio</footer>
    </div>
);

export default Layout;
