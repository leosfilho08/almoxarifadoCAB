import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback } from 'react';
import type { User } from '../types';
import * as api from '../lib/api';

interface AuthContextType {
    user: User | null;
    isAuthLoading: boolean;
    login: (username: string, password: string) => Promise<boolean>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isAuthLoading, setIsAuthLoading] = useState(true);

    const verifyToken = useCallback(async () => {
        const token = sessionStorage.getItem('sga-token');
        if (token) {
            try {
                const sessionUser = await api.getMe();
                setUser({ ...sessionUser, id: sessionUser.id || (sessionUser as any)._id });
            } catch (error) {
                console.error("Sessão inválida:", error);
                sessionStorage.removeItem('sga-token');
                setUser(null);
            }
        }
        setIsAuthLoading(false);
    }, []);

    useEffect(() => {
        setIsAuthLoading(true);
        verifyToken();
    }, [verifyToken]);

    const login = async (username: string, password: string): Promise<boolean> => {
        try {
            const { token, user: loggedInUser } = await api.login(username, password);
            sessionStorage.setItem('sga-token', token);
            setUser({ ...loggedInUser, id: loggedInUser.id || (loggedInUser as any)._id });
            return true;
        } catch (error) {
            console.error("Login failed:", error);
            return false;
        }
    };

    const logout = () => {
        sessionStorage.removeItem('sga-token');
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, isAuthLoading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
