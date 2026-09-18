import React from 'react';
import { useTheme, ThemePref } from '../context/ThemeContext';
import { IconMoon, IconSun, IconMonitor } from './ui/Icons';
import { cn } from './ui/cn';

/** Botão rápido (claro/escuro) usado no cabeçalho. */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className }) => {
    const { isDark, toggle } = useTheme();
    return (
        <button onClick={toggle} title={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'} aria-label="Alternar tema"
            className={cn('inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white transition-colors', className)}>
            {isDark ? <IconSun /> : <IconMoon />}
        </button>
    );
};

/** Seletor completo (Claro / Escuro / Sistema). */
export const ThemeSelector: React.FC = () => {
    const { pref, setPref } = useTheme();
    const opts: { v: ThemePref; label: string; icon: React.ReactNode }[] = [
        { v: 'light', label: 'Claro', icon: <IconSun className="h-4 w-4" /> },
        { v: 'dark', label: 'Escuro', icon: <IconMoon className="h-4 w-4" /> },
        { v: 'system', label: 'Sistema', icon: <IconMonitor className="h-4 w-4" /> },
    ];
    return (
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1">
            {opts.map((o) => (
                <button key={o.v} onClick={() => setPref(o.v)}
                    className={cn('flex flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] font-semibold',
                        pref === o.v ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900')}>
                    {o.icon}{o.label}
                </button>
            ))}
        </div>
    );
};
