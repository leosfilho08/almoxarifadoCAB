import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useIsDataLoading } from './context/DataContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import PublicLabelView from './pages/PublicLabelView';

const LoadingScreen: React.FC = () => (
    <div className="min-h-screen flex items-center justify-center bg-apple-bg">
        <div className="flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-[3px] border-apple-blue/20 border-t-apple-blue rounded-full animate-spin" />
            <p className="text-[15px] font-medium text-apple-secondary">Carregando dados...</p>
        </div>
    </div>
);


const AppContent: React.FC = () => {
    const { user, isAuthLoading } = useAuth();
    const isDataLoading = useIsDataLoading();

    // Mostra o loading enquanto verifica a sessão ou carrega os dados iniciais.
    if (isAuthLoading || (user && isDataLoading)) {
        return <LoadingScreen />;
    }

    if (!user) {
        return <Login />;
    }

    return <Dashboard />;
};

import { Toaster } from 'react-hot-toast';

const App: React.FC = () => {
    // Rota pública: se a URL for /public/label/..., renderiza a view pública sem autenticação.
    if (window.location.pathname.startsWith('/public/label/')) {
        return <PublicLabelView />;
    }

    return (
        <AuthProvider>
            <DataProvider>
                <AppContent />
                <Toaster 
                    position="top-right"
                    toastOptions={{
                        style: {
                            borderRadius: '12px',
                            background: '#1D1D1F',
                            color: '#fff',
                            fontSize: '14px',
                            fontWeight: '500',
                            padding: '12px 16px',
                        },
                    }}
                />
            </DataProvider>
        </AuthProvider>
    );
};

export default App;