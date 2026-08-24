
import React, { useState, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Role, OrderStatus } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { PieChart } from '../components/ui/PieChart';
import { BarChart } from '../components/ui/BarChart';
import type { ProductPriceStats } from '../hooks/useData';

interface HomeProps {
    setActiveView: (view: string) => void;
}

const Home: React.FC<HomeProps> = ({ setActiveView }) => {
    const { user } = useAuth();
    const { products, orders, sectors, productPriceStats } = useData();

    // Hooks precisam rodar incondicionalmente em toda renderização — antes
    // ficavam dentro do `if (Admin)` abaixo, o que violava as Rules of Hooks
    // (React exige a mesma quantidade/ordem de hooks a cada render).
    const [lowStockThreshold, setLowStockThreshold] = useState(20);
    const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
    const [newThreshold, setNewThreshold] = useState(String(lowStockThreshold));

    const priceAnalysisData = useMemo(() => {
        return Array.from(productPriceStats.entries())
            .map(([productId, stats]) => {
                const product = products.find(p => p.id === productId);
                return {
                    productId,
                    productName: product?.name || 'Desconhecido',
                    ...stats
                };
            })
            .filter(item => item.averagePrice > 0)
            .sort((a, b) => Math.abs(b.priceChangePercentage) - Math.abs(a.priceChangePercentage))
            .slice(0, 10);
    }, [productPriceStats, products]);

    const topProductsLast30DaysData = useMemo(() => {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const productRequestCounts = orders
            .filter(order =>
                order.status === OrderStatus.Authorized &&
                new Date(order.createdAt) >= thirtyDaysAgo)
            .flatMap(order => order.items)
            .reduce((acc, item) => {
                if (item.productId) {
                    acc[item.productId.id] = (acc[item.productId.id] || 0) + item.quantity;
                }
                return acc;
            }, {} as Record<string, number>);

        return Object.entries(productRequestCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([productId, quantity]) => ({
                label: products.find(p => p.id === productId)?.name || 'Desconhecido',
                value: quantity
            }));
    }, [orders, products]);

    // Retorna a segunda-feira (00h) da semana da data informada.
    const getWeekStart = (date: Date) => {
        const d = new Date(date);
        d.setHours(0, 0, 0, 0);
        const day = d.getDay(); // 0 = domingo
        const diffToMonday = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diffToMonday);
        return d;
    };

    // Custo médio ponderado pelas entradas (mesma metodologia dos relatórios
    // financeiros); sem histórico de entrada, cai para o preço atual do produto.
    const itemCost = useCallback((productId: string) =>
        productPriceStats.get(productId)?.averagePrice ?? (products.find(p => p.id === productId)?.price || 0),
        [productPriceStats, products]
    );

    const WEEKS_TO_SHOW = 8;

    // Usa effectiveDate (data de referência escolhida na autorização) em vez de
    // authorizedAt/createdAt — é o que corrige a semana de itens retirados
    // presencialmente e só autorizados no sistema depois.
    const weeklySpendingData = useMemo(() => {
        const currentWeekStart = getWeekStart(new Date());
        const buckets = Array.from({ length: WEEKS_TO_SHOW }, (_, i) => {
            const start = new Date(currentWeekStart);
            start.setDate(start.getDate() - (WEEKS_TO_SHOW - 1 - i) * 7);
            return { start, label: start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), value: 0 };
        });

        orders
            .filter(o => o.status === OrderStatus.Authorized)
            .forEach(o => {
                const refDate = o.effectiveDate || o.authorizedAt || o.createdAt;
                const weekStart = getWeekStart(new Date(refDate));
                const bucket = buckets.find(b => b.start.getTime() === weekStart.getTime());
                if (!bucket) return; // fora da janela das últimas semanas
                o.items.forEach(item => {
                    const pId = item.productId?.id;
                    if (!pId) return;
                    bucket.value += item.quantity * itemCost(pId);
                });
            });

        return buckets.map(b => ({ label: b.label, value: Math.round(b.value * 100) / 100 }));
    }, [orders, itemCost]);

    const weeklySpendingTotal = useMemo(
        () => weeklySpendingData.reduce((sum, b) => sum + b.value, 0),
        [weeklySpendingData]
    );

    const topSpendingItemsData = useMemo(() => {
        const windowStart = new Date();
        windowStart.setDate(windowStart.getDate() - WEEKS_TO_SHOW * 7);

        const totals = new Map<string, number>();
        orders
            .filter(o => o.status === OrderStatus.Authorized)
            .forEach(o => {
                const refDate = new Date(o.effectiveDate || o.authorizedAt || o.createdAt);
                if (refDate < windowStart) return;
                o.items.forEach(item => {
                    const pId = item.productId?.id;
                    if (!pId) return;
                    totals.set(pId, (totals.get(pId) || 0) + item.quantity * itemCost(pId));
                });
            });

        return Array.from(totals.entries())
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([pId, value]) => ({
                label: products.find(p => p.id === pId)?.name || 'Desconhecido',
                value: Math.round(value * 100) / 100,
            }));
    }, [orders, itemCost, products]);

    const formatCurrencyShort = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

    const StatCard: React.FC<{ title: string; value: string | number; description?: string; onClick?: () => void; }> = ({ title, value, description, onClick }) => (
        <Card className={`p-6 ${onClick ? 'cursor-pointer hover:shadow-md transition-shadow duration-300' : ''}`} onClick={onClick}>
            <p className="text-[13px] font-medium text-gray-600">{title}</p>
            <p className="mt-2 text-[32px] font-semibold text-gray-900 tracking-tight leading-none">{value}</p>
            {description && <p className="text-[13px] text-gray-500 mt-2">{description}</p>}
        </Card>
    );
    
    const ListCard: React.FC<{ title: string; items: {id: string, text: string}[]; emptyText: string; onViewAllClick?: () => void; }> = ({ title, items, emptyText, onViewAllClick }) => (
        <Card>
            <div className="px-6 py-4 flex justify-between items-center">
                <h3 className="text-[15px] font-semibold text-gray-900">{title}</h3>
                {onViewAllClick && (
                    <button onClick={onViewAllClick} className="text-[13px] font-medium text-apple-blue hover:text-blue-600 transition-colors">
                        Ver Todos
                    </button>
                )}
            </div>
            <ul className="divide-y divide-apple-separator/50">
                {items.length > 0 ? items.map(item => (
                    <li key={item.id} className="px-6 py-3.5 text-[14px] text-gray-900 hover:bg-apple-hover transition-colors">{item.text}</li>
                )) : (
                    <li className="px-6 py-4 text-[14px] text-gray-500">{emptyText}</li>
                )}
            </ul>
        </Card>
    );

    if (user?.role === Role.Admin) {
        const PriceAnalysisCard: React.FC<{ data: typeof priceAnalysisData }> = ({ data }) => {
            return (
                <Card className="lg:col-span-2 p-6">
                    <h3 className="text-[15px] font-semibold text-gray-900 mb-5">Análise de Preços (Top 10 Variações)</h3>
                    <div className="max-h-96 overflow-y-auto custom-scrollbar">
                         {data.length > 0 ? (
                            <div className="space-y-3">
                                {data.map(item => {
                                    const isIncrease = item.priceChangePercentage > 0.1;
                                    const isDecrease = item.priceChangePercentage < -0.1;
                                    const colorClass = isIncrease ? 'text-apple-red' : isDecrease ? 'text-apple-green' : 'text-gray-600';
                                    
                                    return (
                                        <div key={item.productId} className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[13px] items-center p-3 rounded-xl hover:bg-apple-hover transition-colors">
                                            <div className="font-medium text-gray-900 truncate" title={item.productName}>
                                                {item.productName}
                                            </div>
                                            <div>
                                                <span className="text-gray-600">Último: </span>
                                                <span className="font-medium">{item.lastPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
                                            </div>
                                             <div className={`font-semibold flex items-center gap-1 ${colorClass}`}>
                                                {isIncrease && <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>}
                                                {isDecrease && <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>}
                                                {item.priceChangePercentage.toFixed(1)}%
                                             </div>
                                        </div>
                                    );
                                })}
                            </div>
                         ) : (
                            <p className="text-gray-500 text-center py-8 text-[14px]">Nenhum histórico de preços para análise.</p>
                         )}
                    </div>
                </Card>
            );
        };

        const handleSaveThreshold = () => {
            const numThreshold = parseInt(newThreshold, 10);
            if (!isNaN(numThreshold) && numThreshold >= 0) {
                setLowStockThreshold(numThreshold);
                setIsThresholdModalOpen(false);
            } else {
                alert("Por favor, insira um número válido.");
            }
        };

        const pendingOrders = orders.filter(o => o.status === OrderStatus.Pending);
        const lowStockProducts = products.filter(p => p.quantity < lowStockThreshold);

        const orderStatusData = [
            { label: OrderStatus.Pending, value: pendingOrders.length, color: '#FF9500' },
            { label: OrderStatus.Authorized, value: orders.filter(o => o.status === OrderStatus.Authorized).length, color: '#34C759' },
            { label: OrderStatus.Denied, value: orders.filter(o => o.status === OrderStatus.Denied).length, color: '#FF3B30' },
        ];

        return (
            <div className="space-y-8 animate-fade-in">
                {/* Header */}
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Dashboard</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Bem-vindo ao GAP — Colégio Americano Batista</p>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    <StatCard title="Total de Produtos" value={products.length} description="Tipos em estoque" onClick={() => setActiveView('products')} />
                    <StatCard title="Pedidos Pendentes" value={pendingOrders.length} description="Aguardando autorização" onClick={() => setActiveView('orders')} />
                    <Card className="p-6 cursor-pointer hover:shadow-md transition-shadow duration-300" onClick={() => setActiveView('products')}>
                        <div className="flex justify-between items-start">
                            <p className="text-[13px] font-medium text-gray-600">Baixo Estoque</p>
                            <button onClick={(e) => { e.stopPropagation(); setNewThreshold(String(lowStockThreshold)); setIsThresholdModalOpen(true); }} className="p-1 rounded-lg hover:bg-apple-hover text-gray-500 hover:text-apple-blue transition-all">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                            </button>
                        </div>
                        <p className="mt-2 text-[32px] font-semibold text-gray-900 tracking-tight leading-none">{lowStockProducts.length}</p>
                        <p className="text-[13px] text-gray-500 mt-2">Quantidade &lt; {lowStockThreshold}</p>
                    </Card>
                    <StatCard title="Setores Cadastrados" value={sectors.length} onClick={() => setActiveView('sectors')} />
                </div>

                {/* Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <PieChart title="Distribuição de Pedidos por Status" data={orderStatusData} />
                    <BarChart title="Top 5 Produtos Mais Solicitados (Últimos 30 Dias)" data={topProductsLast30DaysData} emptyText="Nenhum pedido autorizado nos últimos 30 dias." />
                </div>

                {/* Gastos Semanais */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <h2 className="text-[17px] font-semibold text-gray-900">Controle de Gastos Semanais</h2>
                            <p className="text-[13px] text-gray-500">
                                Baseado na data de referência escolhida na autorização de cada pedido — não na data em que foi lançado no sistema.
                            </p>
                        </div>
                        <div className="text-right shrink-0 ml-4">
                            <p className="text-[11px] font-medium text-gray-500 uppercase tracking-wide">Total ({WEEKS_TO_SHOW} semanas)</p>
                            <p className="text-[20px] font-bold text-gray-900">{formatCurrencyShort(weeklySpendingTotal)}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <BarChart
                            title={`Gastos por Semana (Últimas ${WEEKS_TO_SHOW} Semanas)`}
                            data={weeklySpendingData}
                            emptyText="Nenhum pedido autorizado nas últimas semanas."
                            formatValue={formatCurrencyShort}
                        />
                        <BarChart
                            title={`Itens de Maior Gasto (Últimas ${WEEKS_TO_SHOW} Semanas)`}
                            data={topSpendingItemsData}
                            emptyText="Nenhum gasto registrado nas últimas semanas."
                            formatValue={formatCurrencyShort}
                        />
                    </div>
                </div>

                {/* Price Analysis */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                     <PriceAnalysisCard data={priceAnalysisData} />
                </div>
                
                {/* Lists */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <ListCard 
                        title="Pedidos Pendentes Recentes"
                        // FIX: Access the `id` property of the populated `sectorId` object for lookup safely.
                        items={pendingOrders.slice(0, 5).map(o => ({id: o.id, text: `Pedido #${o.id.slice(-6)} — ${sectors.find(s=>s.id === o.sectorId?.id)?.name || 'Setor Removido'}`}))}
                        emptyText="Nenhum pedido pendente."
                        onViewAllClick={() => setActiveView('orders')}
                    />
                    <ListCard 
                        title="Produtos com Baixo Estoque"
                        items={lowStockProducts.slice(0, 5).map(p => ({id: p.id, text: `${p.name} — ${p.quantity} ${p.unit || 'unid.'}`}))}
                        emptyText="Nenhum produto com baixo estoque."
                        onViewAllClick={() => setActiveView('products')}
                    />
                </div>

                 <Modal isOpen={isThresholdModalOpen} onClose={() => setIsThresholdModalOpen(false)} title="Editar Limite de Baixo Estoque">
                    <div className="space-y-4">
                        <Input
                            label="Notificar quando a quantidade for menor que:"
                            type="number"
                            value={newThreshold}
                            onChange={(e) => setNewThreshold(e.target.value)}
                            min="0"
                        />
                        <div className="flex justify-end gap-2 pt-4">
                            <Button variant="secondary" onClick={() => setIsThresholdModalOpen(false)}>Cancelar</Button>
                            <Button onClick={handleSaveThreshold}>Salvar</Button>
                        </div>
                    </div>
                </Modal>
            </div>
        );
    }

    if (user?.role === Role.Operator) {
        // FIX: Compare the ID of the populated `createdBy` user object with the current user's ID safely.
        const myOrders = orders.filter(o => o.createdBy?.id === user.id);
        const myPendingOrders = myOrders.filter(o => o.status === OrderStatus.Pending);
        const myAuthorizedOrders = myOrders.filter(o => o.status === OrderStatus.Authorized);

        return (
            <div className="space-y-8 animate-fade-in">
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Dashboard</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Painel de Solicitações — Colégio Americano Batista</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <StatCard title="Meus Pedidos Pendentes" value={myPendingOrders.length} onClick={() => setActiveView('orders')} />
                    <StatCard title="Meus Pedidos Autorizados" value={myAuthorizedOrders.length} onClick={() => setActiveView('orders')} />
                    <Card className="p-6 flex flex-col justify-center items-center">
                        <p className="text-[15px] font-medium text-gray-900 mb-4">Ações Rápidas</p>
                        <Button onClick={() => setActiveView('new-order')}>
                            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                            Novo Pedido
                        </Button>
                    </Card>
                </div>
                <ListCard 
                    title="Meus Últimos Pedidos"
                    items={myOrders.slice(0, 5).map(o => ({id: o.id, text: `Pedido #${o.id.slice(-6)} — Status: ${o.status}`}))}
                    emptyText="Você ainda não fez nenhum pedido."
                    onViewAllClick={() => setActiveView('orders')}
                />
            </div>
        );
    }

    return null;
};

export default Home;
