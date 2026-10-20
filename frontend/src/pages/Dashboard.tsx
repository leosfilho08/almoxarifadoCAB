import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { Spinner, EmptyState } from '../components/ui/Common';
import { Button } from '../components/ui/Button';
import type { OrderItem } from '../types';
import { useRoute } from '../lib/router';
import { useData } from '../context/DataContext';
import type { CollectionKey } from '../hooks/useData';

// Cada tela é carregada sob demanda (primeiro acesso mais rápido)
const Home = lazy(() => import('./Home'));
const Products = lazy(() => import('./Products'));
const Sectors = lazy(() => import('./Sectors'));
const Orders = lazy(() => import('./Orders'));
const NewOrder = lazy(() => import('./NewOrder'));
const Reports = lazy(() => import('./Reports'));
const Suppliers = lazy(() => import('./Suppliers'));
const Users = lazy(() => import('./Users'));
const Settings = lazy(() => import('./Settings'));
const ProductEntries = lazy(() => import('./ProductEntries'));
const Inventory = lazy(() => import('./Inventory'));
const AuditLog = lazy(() => import('./AuditLog'));
const Labels = lazy(() => import('./Labels'));
const Patrimonies = lazy(() => import('./Patrimonies'));
const PatrimonyFichas = lazy(() => import('./PatrimonyFichas'));
const PatrimonySectors = lazy(() => import('./PatrimonySectors'));
const PatrimonyLocations = lazy(() => import('./PatrimonyLocations'));
const PatrimonyResponsibles = lazy(() => import('./PatrimonyResponsibles'));
const PatrimonyMovements = lazy(() => import('./PatrimonyMovements'));

const VIEW_KEY = 'gap-view';

// Coleções que cada tela precisa além das essenciais (estas chegam em segundo plano depois do login)
const PATRIMONIO: CollectionKey[] = ['patrimonies', 'patrimonySectors', 'patrimonyLocations', 'patrimonyResponsibles'];
const VIEW_DEPS: Record<string, CollectionKey[]> = {
    products: ['productEntries', 'suppliers'],
    entries: ['productEntries', 'suppliers'],
    suppliers: ['suppliers'],
    users: ['users'],
    labels: PATRIMONIO,
    reports: ['productEntries', 'suppliers', ...PATRIMONIO],
    patrimony: PATRIMONIO,
    'patrimony-fichas': PATRIMONIO,
    'patrimony-sectors': PATRIMONIO,
    'patrimony-locations': PATRIMONIO,
    'patrimony-responsibles': PATRIMONIO,
    'patrimony-movements': [...PATRIMONIO, 'patrimonyMovements'],
};
// Telas que precisam do histórico completo de pedidos (o login traz só os recentes)
const FULL_ORDER_HISTORY = new Set(['entries']);
const CART_KEY = 'gap-cart';

const Dashboard: React.FC = () => {
    // A tela atual vem da URL: cada uma tem endereço próprio e o botão Voltar funciona
    const [activeView, setActiveView] = useRoute(sessionStorage.getItem(VIEW_KEY) || 'home');
    const { isReady, ordersComplete, loadAllOrders } = useData();
    const needsAllOrders = FULL_ORDER_HISTORY.has(activeView);
    const [historyFailed, setHistoryFailed] = useState(false);
    const loadHistory = useCallback(() => { setHistoryFailed(false); loadAllOrders().then((ok) => setHistoryFailed(!ok)); }, [loadAllOrders]);
    useEffect(() => { if (needsAllOrders && !ordersComplete) loadHistory(); }, [needsAllOrders, ordersComplete, loadHistory]);
    // Carrinho do "Novo pedido" persiste ao trocar de tela ou recarregar a página
    const [newOrderCart, setNewOrderCart] = useState<OrderItem[]>(() => {
        try { return JSON.parse(sessionStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
    });
    const [newOrderSector, setNewOrderSector] = useState(() => sessionStorage.getItem(`${CART_KEY}-sector`) || '');

    useEffect(() => {
        sessionStorage.setItem(VIEW_KEY, activeView);
        // garante que a URL acompanhe a tela (ex.: primeira abertura)
        if (window.location.pathname === '/' && activeView !== 'home') setActiveView(activeView, { replace: true });
    }, [activeView, setActiveView]);
    useEffect(() => { sessionStorage.setItem(CART_KEY, JSON.stringify(newOrderCart)); }, [newOrderCart]);
    useEffect(() => { sessionStorage.setItem(`${CART_KEY}-sector`, newOrderSector); }, [newOrderSector]);

    const renderView = () => {
        switch (activeView) {
            case 'products': return <Products />;
            case 'labels': return <Labels />;
            case 'entries': return <ProductEntries />;
            case 'inventory': return <Inventory />;
            case 'patrimony': return <Patrimonies />;
            case 'patrimony-fichas': return <PatrimonyFichas />;
            case 'patrimony-sectors': return <PatrimonySectors />;
            case 'patrimony-locations': return <PatrimonyLocations />;
            case 'patrimony-responsibles': return <PatrimonyResponsibles />;
            case 'patrimony-movements': return <PatrimonyMovements />;
            case 'sectors': return <Sectors />;
            case 'suppliers': return <Suppliers />;
            case 'users': return <Users />;
            case 'settings': return <Settings />;
            case 'audit': return <AuditLog />;
            case 'new-order':
                return <NewOrder setActiveView={setActiveView} cart={newOrderCart} setCart={setNewOrderCart} selectedSector={newOrderSector} setSelectedSector={setNewOrderSector} />;
            case 'reports': return <Reports />;
            case 'orders': return <Orders setActiveView={setActiveView} onRepeat={(itens, setor) => { setNewOrderCart(itens as any); if (setor) setNewOrderSector(setor); }} />;
            case 'home':
            default: return <Home setActiveView={setActiveView} cartCount={newOrderCart.length} />;
        }
    };

    return (
        <Layout activeView={activeView} setActiveView={setActiveView}>
            <Suspense fallback={<Spinner label="Carregando tela..." className="py-24" />}>
                {needsAllOrders && !ordersComplete && historyFailed
                    ? <EmptyState className="py-24" title="Não foi possível carregar o histórico de pedidos" description="Verifique a conexão com o servidor e tente de novo."
                        action={<Button onClick={loadHistory}>Tentar novamente</Button>} />
                    : isReady(VIEW_DEPS[activeView] || []) && (!needsAllOrders || ordersComplete)
                        ? <div key={activeView} className="animate-fade-in">{renderView()}</div>
                        : <Spinner label="Carregando dados desta tela..." className="py-24" />}
            </Suspense>
        </Layout>
    );
};

export default Dashboard;
