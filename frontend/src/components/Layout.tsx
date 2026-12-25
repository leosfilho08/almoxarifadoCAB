import React, { useEffect } from 'react';
import Header from './Header';
import { ChangePasswordModal } from './ChangePasswordModal';
import { useAuth } from '../context/AuthContext';

interface LayoutProps { children: React.ReactNode; activeView: string; setActiveView: (view: string) => void; }

/** Obriga a troca quando o login foi feito com senha padrão ou fraca (ex.: admin/admin). */
const TrocaSenhaObrigatoria: React.FC = () => {
    const { user } = useAuth();
    return <ChangePasswordModal isOpen={!!user?.mustChangePassword} obrigatoria />;
};

/** Faz o brilho dos cartões acompanhar o ponteiro (um único ouvinte; ignora toque e não custa nada com o mouse parado). */
const useSpotlight = () => useEffect(() => {
    let quadro = 0;
    const mover = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        const alvo = (e.target as HTMLElement | null)?.closest?.('.spotlight') as HTMLElement | null;
        if (!alvo) return;
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => {
            const r = alvo.getBoundingClientRect();
            alvo.style.setProperty('--mx', `${e.clientX - r.left}px`);
            alvo.style.setProperty('--my', `${e.clientY - r.top}px`);
        });
    };
    document.addEventListener('pointermove', mover, { passive: true });
    return () => { document.removeEventListener('pointermove', mover); cancelAnimationFrame(quadro); };
}, []);

const Layout: React.FC<LayoutProps> = ({ children, activeView, setActiveView }) => {
    useSpotlight();
    return (
    <div className="app-backdrop min-h-screen bg-app pb-14 lg:pb-0">
        <Header activeView={activeView} setActiveView={setActiveView} />
        <main key={activeView} className="page-enter mx-auto max-w-7xl px-3 py-5 sm:px-6 lg:px-8">{children}</main>
        <footer className="py-6 text-center text-xs text-gray-500 print:hidden">GAP · Colégio Americano Batista — Gestão de Almoxarifado e Patrimônio · <span className="kbd">Ctrl K</span> busca rápida</footer>
        <TrocaSenhaObrigatoria />
    </div>
    );
};

export default Layout;
