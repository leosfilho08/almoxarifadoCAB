import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Role, OrderStatus, Order } from '../types';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { PieChart } from '../components/ui/PieChart';
import { BarChart } from '../components/ui/BarChart';
import { StatCard, EmptyState } from '../components/ui/Common';
import { IconBox, IconClipboard, IconAlert, IconBuilding, IconEdit, IconCart, IconCheck, IconX, IconArrowUp, IconArrowDown, IconChevronRight } from '../components/ui/Icons';
import { brl, dateTimeBR, shortId } from '../lib/format';

interface HomeProps { setActiveView: (view: string) => void; cartCount?: number; }

const statusVariant = (s: OrderStatus) => (s === OrderStatus.Pending ? 'warning' : s === OrderStatus.Authorized ? 'success' : 'danger');
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const LOW_KEY = 'gap-low-stock';

const OrderRow: React.FC<{ order: Order; onClick: () => void; showSector?: boolean }> = ({ order, onClick }) => (
    <li>
        <button onClick={onClick} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-gray-50">
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900">Pedido #{shortId(order.id)} <span className="font-normal text-gray-500">· {order.sectorId?.name || 'Setor removido'}</span></p>
                <p className="text-xs text-gray-500">{dateTimeBR(order.createdAt)} · {order.items.length} item(ns){order.createdBy?.name ? ` · ${order.createdBy.name}` : ''}</p>
            </div>
            <Badge variant={statusVariant(order.status)}>{order.status}</Badge>
            <IconChevronRight className="h-4 w-4 text-gray-400" />
        </button>
    </li>
);

const AdminHome: React.FC<HomeProps> = ({ setActiveView }) => {
    const { products, orders, patrimonies, patrimonyLocations, productPriceStats } = useData();
    const [threshold, setThreshold] = useState(() => Number(localStorage.getItem(LOW_KEY)) || 20);
    const [modal, setModal] = useState(false);
    const [draft, setDraft] = useState(String(threshold));

    const active = useMemo(() => products.filter((p) => p.isActive !== false), [products]);
    const pending = useMemo(() => orders.filter((o) => o.status === OrderStatus.Pending), [orders]);
    const lowStock = useMemo(() => active.filter((p) => p.quantity < threshold).sort((a, b) => a.quantity - b.quantity), [active, threshold]);
    const stockValue = useMemo(() => active.reduce((s, p) => s + (p.price || 0) * p.quantity, 0), [active]);

    const statusData = useMemo(() => [
        { label: OrderStatus.Pending, value: pending.length, color: '#f59e0b' },
        { label: OrderStatus.Authorized, value: orders.filter((o) => o.status === OrderStatus.Authorized).length, color: '#10b981' },
        { label: OrderStatus.Denied, value: orders.filter((o) => o.status === OrderStatus.Denied).length, color: '#f43f5e' },
    ], [orders, pending]);

    const top30 = useMemo(() => {
        const since = Date.now() - 30 * 864e5;
        const acc = new Map<string, { label: string; value: number }>();
        for (const o of orders) {
            if (o.status !== OrderStatus.Authorized || new Date(o.authorizedAt || o.createdAt).getTime() < since) continue;
            for (const i of o.items) {
                if (!i.productId) continue;
                const cur = acc.get(i.productId.id) || { label: i.productId.name, value: 0 };
                cur.value += i.unitType === 'fraction' ? i.quantity / (i.productId.unitsPerPack || 1) : i.quantity;
                acc.set(i.productId.id, cur);
            }
        }
        // desconta devoluções (material que voltou ao estoque)
        for (const o of orders) for (const r of o.returns || []) {
            if (new Date(r.returnedAt).getTime() < since) continue;
            for (const i of r.items) {
                const id = (i.productId as any)?.id; const cur = id && acc.get(id);
                if (cur) cur.value -= (i.unitType === 'fraction' ? i.quantity / ((i.productId as any)?.unitsPerPack || 1) : i.quantity);
            }
        }
        return Array.from(acc.values()).map((x) => ({ ...x, value: Math.round(x.value * 100) / 100 })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);
    }, [orders]);

    const priceVariations = useMemo(() => {
        const names = new Map(products.map((p) => [p.id, p.name]));
        return Array.from(productPriceStats.entries())
            .map(([id, s]) => ({ id, name: names.get(id) || 'Desconhecido', ...s }))
            .filter((x) => x.averagePrice > 0 && Math.abs(x.priceChangePercentage) > 0.1)
            .sort((a, b) => Math.abs(b.priceChangePercentage) - Math.abs(a.priceChangePercentage))
            .slice(0, 8);
    }, [productPriceStats, products]);

    const saveThreshold = () => {
        const n = parseInt(draft, 10);
        if (isNaN(n) || n < 0) return;
        setThreshold(n);
        localStorage.setItem(LOW_KEY, String(n));
        setModal(false);
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl md:text-3xl font-black tracking-tight text-gray-900">Painel administrativo</h1>
                <p className="text-sm text-gray-500">Visão geral do almoxarifado e patrimônio do Colégio Americano Batista.</p>
            </div>

            {pending.length > 0 && (
                <button onClick={() => setActiveView('orders')} className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-left hover:bg-amber-100 transition-colors">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><IconClipboard /></span>
                    <span className="flex-1">
                        <span className="block font-bold text-amber-800">{pending.length} pedido(s) aguardando autorização</span>
                        <span className="block text-sm text-amber-700">Clique para revisar, autorizar e imprimir o comprovante de retirada.</span>
                    </span>
                    <IconChevronRight className="text-amber-700" />
                </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Produtos ativos" value={active.length} description={`Estoque avaliado em ${brl(stockValue)}`} icon={<IconBox />} onClick={() => setActiveView('products')} />
                <StatCard title="Pedidos pendentes" value={pending.length} description="Aguardando autorização" icon={<IconClipboard />} tone="amber" onClick={() => setActiveView('orders')} />
                <StatCard title="Baixo estoque" value={lowStock.length} description={`Quantidade menor que ${threshold}`} icon={<IconAlert />} tone="rose" onClick={() => setActiveView('products')}
                    action={<span role="button" tabIndex={0} title="Alterar limite" onClick={(e) => { e.stopPropagation(); setDraft(String(threshold)); setModal(true); }} className="rounded p-1 text-gray-400 hover:text-primary-600"><IconEdit className="h-4 w-4" /></span>} />
                <StatCard title="Bens patrimoniais" value={patrimonies.length.toLocaleString('pt-BR')} description={`${patrimonyLocations.length} locais cadastrados`} icon={<IconBuilding />} tone="indigo" onClick={() => setActiveView('patrimony')} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <PieChart title="Pedidos por status" data={statusData} />
                <BarChart title="Mais retirados (últimos 30 dias)" data={top30} emptyText="Nenhum pedido autorizado nos últimos 30 dias." />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                    <CardHeader title="Pedidos pendentes" subtitle="Mais antigos primeiro" actions={<Button size="sm" variant="ghost" onClick={() => setActiveView('orders')}>Ver todos</Button>} />
                    {pending.length ? (
                        <ul className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
                            {[...pending].reverse().slice(0, 8).map((o) => <OrderRow key={o.id} order={o} onClick={() => setActiveView('orders')} />)}
                        </ul>
                    ) : <EmptyState title="Tudo em dia" description="Nenhum pedido aguardando autorização." icon={<IconCheck className="h-7 w-7" />} />}
                </Card>
                <Card>
                    <CardHeader title="Produtos com baixo estoque" subtitle={`Abaixo de ${threshold} unidades`} actions={<Button size="sm" variant="ghost" onClick={() => setActiveView('products')}>Ver produtos</Button>} />
                    {lowStock.length ? (
                        <ul className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
                            {lowStock.slice(0, 10).map((p) => (
                                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                                    <span className="truncate text-sm text-gray-800">{p.name}</span>
                                    <span className={`chip ${p.quantity === 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{p.quantity} {p.unit}</span>
                                </li>
                            ))}
                        </ul>
                    ) : <EmptyState title="Estoque saudável" description="Nenhum produto abaixo do limite." icon={<IconCheck className="h-7 w-7" />} />}
                </Card>
            </div>

            <Card>
                <CardHeader title="Variação de preços de compra" subtitle="Último preço pago comparado ao custo médio das notas fiscais" />
                {priceVariations.length ? (
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead><tr><th>Produto</th><th className="!text-right">Último</th><th className="!text-right">Médio</th><th className="!text-right">Variação</th></tr></thead>
                            <tbody>
                                {priceVariations.map((x) => {
                                    const up = x.priceChangePercentage > 0;
                                    return (
                                        <tr key={x.id}>
                                            <td className="font-medium text-gray-900">{x.name}</td>
                                            <td className="text-right">{brl(x.lastPrice, 4)}</td>
                                            <td className="text-right">{brl(x.averagePrice, 4)}</td>
                                            <td className={`text-right font-bold ${up ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                <span className="inline-flex items-center gap-1">{up ? <IconArrowUp className="h-4 w-4" /> : <IconArrowDown className="h-4 w-4" />}{x.priceChangePercentage.toFixed(1)}%</span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : <EmptyState title="Sem variações relevantes" description="O histórico de notas fiscais ainda não mostra mudanças de preço." />}
            </Card>

            <Modal isOpen={modal} onClose={() => setModal(false)} title="Limite de baixo estoque" size="sm"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button><Button onClick={saveThreshold}>Salvar</Button></div>}>
                <Input label="Alertar quando a quantidade for menor que:" type="number" min="0" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
            </Modal>
        </div>
    );
};

const OperatorHome: React.FC<HomeProps> = ({ setActiveView, cartCount = 0 }) => {
    const { user } = useAuth();
    const { orders } = useData();
    const mine = useMemo(() => orders.filter((o) => o.createdBy?.id === user?.id), [orders, user]);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const pending = mine.filter((o) => o.status === OrderStatus.Pending);
    const authorizedMonth = mine.filter((o) => o.status === OrderStatus.Authorized && new Date(o.authorizedAt || o.createdAt).getTime() >= monthStart);
    const denied = mine.filter((o) => o.status === OrderStatus.Denied);

    return (
        <div className="space-y-6">
            <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 to-primary-800 dark:from-ink-800 dark:to-ink-900 dark:border dark:border-white/10 p-6 sm:p-8 text-white shadow-lg">
                <p className="text-sm font-semibold text-white/80">{greeting()},</p>
                <h1 className="text-2xl sm:text-3xl font-black">{user?.name?.split(' ')[0]} 👋</h1>
                <p className="mt-2 max-w-xl text-white/85">Precisa de material? Monte seu pedido em poucos cliques. Enquanto o pedido estiver <b>pendente</b>, você ainda pode adicionar itens nele.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                    <Button size="lg" className="bg-white text-primary-800 hover:bg-primary-50 dark:bg-primary-600 dark:text-white dark:hover:bg-primary-500" icon={<IconCart />} onClick={() => setActiveView('new-order')}>
                        {cartCount ? `Continuar pedido (${cartCount} ${cartCount === 1 ? 'item' : 'itens'})` : 'Fazer novo pedido'}
                    </Button>
                    <Button size="lg" variant="ghost" className="text-white hover:bg-white/15 hover:text-white" onClick={() => setActiveView('orders')}>Ver meus pedidos</Button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard title="Aguardando" value={pending.length} description="Pedidos pendentes" icon={<IconClipboard />} tone="amber" onClick={() => setActiveView('orders')} />
                <StatCard title="Autorizados no mês" value={authorizedMonth.length} description="Prontos / retirados" icon={<IconCheck />} tone="emerald" onClick={() => setActiveView('orders')} />
                <StatCard title="Negados" value={denied.length} description="Total" icon={<IconX />} tone="rose" onClick={() => setActiveView('orders')} />
            </div>

            <Card>
                <CardHeader title="Meus últimos pedidos" actions={<Button size="sm" variant="ghost" onClick={() => setActiveView('orders')}>Ver todos</Button>} />
                {mine.length ? (
                    <ul className="divide-y divide-gray-100">{mine.slice(0, 6).map((o) => <OrderRow key={o.id} order={o} onClick={() => setActiveView('orders')} />)}</ul>
                ) : (
                    <EmptyState title="Você ainda não fez pedidos" description="Seu primeiro pedido leva menos de um minuto." action={<Button icon={<IconCart />} onClick={() => setActiveView('new-order')}>Fazer pedido</Button>} />
                )}
            </Card>
        </div>
    );
};

const Home: React.FC<HomeProps> = (props) => {
    const { user } = useAuth();
    return user?.role === Role.Admin ? <AdminHome {...props} /> : <OperatorHome {...props} />;
};

export default Home;
