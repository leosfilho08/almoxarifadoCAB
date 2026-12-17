import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
interface ThemeCtx { pref: ThemePref; isDark: boolean; setPref: (p: ThemePref) => void; toggle: () => void; }

const ThemeContext = createContext<ThemeCtx | undefined>(undefined);
const KEY = 'gap-theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

const apply = (dark: boolean) => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#18243d' : '#ffffff');
    window.setTimeout(() => root.classList.remove('theme-transition'), 300);
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [pref, setPrefState] = useState<ThemePref>(() => (localStorage.getItem(KEY) as ThemePref) || 'system');
    const [systemDark, setSystemDark] = useState(() => media().matches);

    useEffect(() => {
        const m = media();
        const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
        m.addEventListener('change', onChange);
        return () => m.removeEventListener('change', onChange);
    }, []);

    const isDark = pref === 'dark' || (pref === 'system' && systemDark);
    useEffect(() => apply(isDark), [isDark]);

    const setPref = useCallback((p: ThemePref) => { localStorage.setItem(KEY, p); setPrefState(p); }, []);
    const toggle = useCallback(() => setPref(isDark ? 'light' : 'dark'), [isDark, setPref]);

    const value = useMemo(() => ({ pref, isDark, setPref, toggle }), [pref, isDark, setPref, toggle]);
    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
    const ctx = useContext(ThemeContext);
    if (!ctx) throw new Error('useTheme deve ser usado dentro de ThemeProvider');
    return ctx;
};
