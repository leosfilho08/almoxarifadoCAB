import React, { Suspense, lazy } from 'react';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useIsDataLoading } from './context/DataContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ConfirmProvider } from './components/ui/ConfirmProvider';
import Login from './pages/Login';
import logo from './logo-cab.png';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const PublicLabelView = lazy(() => import('./pages/PublicLabelView'));
const PublicStorageView = lazy(() => import('./pages/PublicStorageView'));
const PublicStockView = lazy(() => import('./pages/PublicStockView'));
const PublicPatrimonyView = lazy(() => import('./pages/PublicPatrimonyView'));
const PublicPatrimonySearch = lazy(() => import('./pages/PublicPatrimonySearch'));
const PublicRequestView = lazy(() => import('./pages/PublicRequestView'));
const PublicReceiptView = lazy(() => import('./pages/PublicReceiptView'));

const LoadingScreen: React.FC<{ text?: string }> = ({ text = 'Carregando dados...' }) => (
    <div className="min-h-screen flex items-center justify-center bg-app">
        <div className="flex flex-col items-center">
            <img src={logo} alt="" className="h-20 w-auto animate-pulse" />
            <div className="mt-6 h-1.5 w-40 overflow-hidden rounded-full bg-gray-200">
                <div className="h-full w-1/2 animate-[slideUp_1s_ease-in-out_infinite] rounded-full bg-primary-500" style={{ animation: 'loadbar 1.1s ease-in-out infinite' }} />
            </div>
            <p className="mt-3 text-sm font-semibold text-gray-600">{text}</p>
            <style>{`@keyframes loadbar{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}`}</style>
        </div>
    </div>
);

const AppContent: React.FC = () => {
    const { user, isAuthLoading } = useAuth();
    const isDataLoading = useIsDataLoading();
    if (isAuthLoading) return <LoadingScreen text="Verificando sessão..." />;
    if (!user) return <Login />;
    if (isDataLoading) return <LoadingScreen />;
    return (
        <Suspense fallback={<LoadingScreen text="Abrindo..." />}>
            <Dashboard />
        </Suspense>
    );
};

const ThemedToaster: React.FC = () => {
    const { isDark } = useTheme();
    return (
        <Toaster
            position="top-right"
            toastOptions={{
                duration: 3500,
                style: isDark
                    ? { background: '#1b2436', color: '#e5e7eb', border: '1px solid #2d394d' }
                    : { background: '#ffffff', color: '#111827', border: '1px solid #e5e7eb' },
            }}
        />
    );
};

const App: React.FC = () => {
    // Rota pública: confirmação de recebimento (/receber/:codigo) — sem login, substitui a assinatura
    if (window.location.pathname.startsWith('/receber/')) {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Abrindo o recibo..." />}><PublicReceiptView /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: pedido de material pelo QR Code do setor (/solicitar/:codigo) — sem login
    if (window.location.pathname.startsWith('/solicitar/')) {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Abrindo o pedido do setor..." />}><PublicRequestView /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: consulta de patrimônio por nome/categoria (/public/patrimonio) — sem login
    if (window.location.pathname.replace(/\/+$/, '') === '/public/patrimonio') {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Abrindo a consulta..." />}><PublicPatrimonySearch /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: QR Code da plaqueta de patrimônio (/public/patrimonio/:tombamento) — sem login
    if (window.location.pathname.startsWith('/public/patrimonio/')) {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Carregando bem patrimonial..." />}><PublicPatrimonyView /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: QR Code de armário/prateleira (/public/local/:id) — sem login
    if (window.location.pathname.startsWith('/public/local/')) {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Abrindo o local..." />}><PublicStorageView /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: consulta do estoque (QR Code do formulário de pedido) — sem login
    if (window.location.pathname.replace(/\/+$/, '') === '/public/estoque') {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Consultando o estoque..." />}><PublicStockView /></Suspense>
            </ThemeProvider>
        );
    }
    // Rota pública: QR Code das etiquetas de produto (/public/label/:id) — sem login
    if (window.location.pathname.startsWith('/public/label/')) {
        return (
            <ThemeProvider>
                <Suspense fallback={<LoadingScreen text="Carregando etiqueta..." />}><PublicLabelView /></Suspense>
            </ThemeProvider>
        );
    }
    return (
        <ThemeProvider>
            <AuthProvider>
                <DataProvider>
                    <ConfirmProvider>
                        <AppContent />
                        <ThemedToaster />
                    </ConfirmProvider>
                </DataProvider>
            </AuthProvider>
        </ThemeProvider>
    );
};

export default App;
