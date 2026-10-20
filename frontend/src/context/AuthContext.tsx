import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import type { User } from '../types';
import * as api from '../lib/api';

interface AuthContextType {
    user: User | null;
    isAuthLoading: boolean;
    login: (username: string, password: string, remember?: boolean) => Promise<boolean>;
    logout: () => void;
    markPasswordChanged: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isAuthLoading, setIsAuthLoading] = useState(true);

    useEffect(() => {
        (async () => {
            if (api.getToken()) {
                try {
                    const u = await api.getMe();
                    setUser({ ...u, id: u.id || (u as any)._id });
                } catch {
                    api.clearToken();
                }
            }
            setIsAuthLoading(false);
        })();
    }, []);

    // Sessão expirada em qualquer chamada da API -> volta para o login
    useEffect(() => {
        const onExpired = () => {
            setUser((prev) => {
                if (prev) toast.error('Sua sessão expirou. Entre novamente.');
                return null;
            });
        };
        window.addEventListener('gap:session-expired', onExpired);
        return () => window.removeEventListener('gap:session-expired', onExpired);
    }, []);

    const login = useCallback(async (username: string, password: string, remember = false) => {
        try {
            const { token, user: u } = await api.login(username.trim().toLowerCase(), password);
            api.setToken(token, remember);
            setUser({ ...u, id: u.id || (u as any)._id });
            return true;
        } catch (error) {
            if (error instanceof api.ApiError && error.status === 0) throw error;
            return false;
        }
    }, []);

    const logout = useCallback(() => { api.clearToken(); setUser(null); }, []);
    /** Depois de trocar a senha, libera o uso do sistema. */
    const markPasswordChanged = useCallback(() => setUser((u) => (u ? { ...u, mustChangePassword: false } : u)), []);

    const value = useMemo(() => ({ user, isAuthLoading, login, logout, markPasswordChanged }), [user, isAuthLoading, login, logout, markPasswordChanged]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within an AuthProvider');
    return context;
};
