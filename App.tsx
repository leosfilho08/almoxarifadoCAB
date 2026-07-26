import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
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

// Área autenticada da aplicação (todas as rotas exceto a etiqueta pública).
const AuthenticatedApp: React.FC = () => (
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

const App: React.FC = () => (
    <BrowserRouter>
        <Routes>
            {/* Rota pública: acessível sem autenticação. */}
            <Route path="/public/label/:productId" element={<PublicLabelView />} />
            <Route path="/*" element={<AuthenticatedApp />} />
        </Routes>
    </BrowserRouter>
);

export default App;
