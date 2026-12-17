import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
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
import { IconBox, IconClipboard, IconAlert, IconBuilding, IconEdit, IconCart, IconCheck, IconX, IconArrowUp, IconArrowDown, IconChevronRight, IconClock } from '../components/ui/Icons';
import { brl, dateTimeBR, shortId } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { describeItem, saiuDoEstoque, dataDaSaida } from '../lib/units';
import { stockEquivalent } from '../lib/units';
import { UnitType } from '../types';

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
    // Mesmas regras da tela de Produtos: embalagens + avulsas, e valor pelo custo médio ponderado
    const lowStock = useMemo(() => active.filter((p) => { const eq = stockEquivalent(p); return p.reorderPoint != null ? eq <= p.reorderPoint : eq < threshold; }).sort((a, b) => stockEquivalent(a) - stockEquivalent(b)), [active, threshold]);
    const stockValue = useMemo(() => active.reduce((s, p) => s + (productPriceStats.get(p.id)?.averagePrice ?? p.price ?? 0) * stockEquivalent(p), 0), [active, productPriceStats]);

    const statusData = useMemo(() => [
        { label: OrderStatus.Pending, value: pending.length, color: '#f59e0b' },
        { label: OrderStatus.Authorized, value: orders.filter((o) => o.status === OrderStatus.Authorized).length, color: '#10b981' },
        { label: OrderStatus.Denied, value: orders.filter((o) => o.status === OrderStatus.Denied).length, color: '#f43f5e' },
    ], [orders, pending]);

    const top30 = useMemo(() => {
        const since = Date.now() - 30 * 864e5;
        const acc = new Map<string, { label: string; value: number }>();
        for (const o of orders) {
            if (!saiuDoEstoque(o) || dataDaSaida(o).getTime() < since) continue;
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

/* ───────────────── Painel de aprovação (perfil Aprovador) ───────────────── */
const ApproverHome: React.FC<HomeProps> = ({ setActiveView }) => {
    const { user } = useAuth();
    const { orders, products, updateOrderStatus } = useData();
    const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
    const [processando, setProcessando] = useState('');
    const [negando, setNegando] = useState<Order | null>(null);

    const pendentes = useMemo(
        () => orders.filter((o) => o.status === OrderStatus.Pending).slice().reverse(),  // mais antigos primeiro
        [orders]
    );
    const estoque = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

    const semEstoque = (o: Order) => o.items.some((i) => {
        const p = i.productId && estoque.get(i.productId.id);
        if (!p) return true;
        const pedido = (i.unitType as UnitType) === 'fraction' ? i.quantity / (p.unitsPerPack || 1) : i.quantity;
        return pedido > stockEquivalent(p);
    });

    const decidir = async (o: Order, status: OrderStatus) => {
        setProcessando(o.id);
        try {
            await updateOrderStatus(o.id, status);
            toast.success(status === OrderStatus.Authorized ? `Pedido #${shortId(o.id)} autorizado.` : `Pedido #${shortId(o.id)} negado.`);
            setSelecionados((prev) => { const n = new Set(prev); n.delete(o.id); return n; });
        } finally { setProcessando(''); }
    };

    const autorizarSelecionados = async () => {
        const lista = pendentes.filter((o) => selecionados.has(o.id));
        if (!lista.length) return;
        setProcessando('lote');
        let ok = 0;
        for (const o of lista) {
            try { await updateOrderStatus(o.id, OrderStatus.Authorized); ok++; } catch { /* mensagem já exibida */ }
        }
        setProcessando('');
        setSelecionados(new Set());
        toast.success(`${ok} de ${lista.length} pedido(s) autorizados.`);
    };

    const idadeEmHoras = (o: Order) => Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 3600000);

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl md:text-3xl font-black tracking-tight text-gray-900">Aprovações</h1>
                    <p className="text-sm text-gray-500">Olá, {user?.name?.split(' ')[0]}. Estes pedidos aguardam a sua decisão.</p>
                </div>
                {selecionados.size > 0 && (
                    <Button variant="success" loading={processando === 'lote'} icon={<IconCheck />} onClick={autorizarSelecionados}>
                        Autorizar {selecionados.size} selecionado(s)
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard title="Aguardando você" value={pendentes.length} description="Pedidos pendentes" icon={<IconClipboard />} tone="amber" />
                <StatCard title="Mais antigo" value={pendentes.length ? `${idadeEmHoras(pendentes[0])}h` : '—'} description="Tempo de espera" icon={<IconClock />} tone="rose" />
                <StatCard title="Autorizados no mês" value={orders.filter((o) => o.status === OrderStatus.Authorized && new Date(o.authorizedAt || o.createdAt) >= new Date(new Date().getFullYear(), new Date().getMonth(), 1)).length}
                    description="Já liberados" icon={<IconCheck />} tone="emerald" onClick={() => setActiveView('orders')} />
            </div>

            {pendentes.length === 0 ? (
                <Card><EmptyState title="Nada pendente" description="Todos os pedidos já foram decididos. Obrigado!" icon={<IconCheck className="h-7 w-7" />} /></Card>
            ) : (
                <div className="space-y-3">
                    {pendentes.map((o) => {
                        const alerta = semEstoque(o);
                        const horas = idadeEmHoras(o);
                        return (
                            <Card key={o.id} className={`p-4 sm:p-5 ${horas >= 48 ? 'border-l-4 border-l-rose-400' : ''}`}>
                                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                                    <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                                        <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={selecionados.has(o.id)}
                                            onChange={() => setSelecionados((prev) => { const n = new Set(prev); n.has(o.id) ? n.delete(o.id) : n.add(o.id); return n; })}
                                            aria-label={`Selecionar pedido ${shortId(o.id)}`} />
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-black text-gray-900">#{shortId(o.id)}</span>
                                                <span className="text-sm font-semibold text-gray-700">{o.sectorId?.name || 'Setor removido'}</span>
                                                {horas >= 48 && <Badge variant="danger">{horas}h de espera</Badge>}
                                                {(o as any).origin === 'qr' && <Badge variant="info">Via QR do setor</Badge>}
                                                {alerta && <Badge variant="warning">Estoque insuficiente</Badge>}
                                            </div>
                                            <p className="text-xs text-gray-500">
                                                {dateTimeBR(o.createdAt)} · solicitado por <b className="text-gray-700">{o.createdBy?.name || (o as any).requesterName || '—'}</b>
                                                {(o as any).requesterContact ? ` · ${(o as any).requesterContact}` : ''}
                                            </p>
                                            {o.comments && <p className="mt-1 text-sm italic text-gray-600">“{o.comments}”</p>}
                                            <ul className="mt-2 flex flex-wrap gap-2">
                                                {o.items.map((i, k) => {
                                                    const p = i.productId && estoque.get(i.productId.id);
                                                    return (
                                                        <li key={k} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-sm">
                                                            <span className="max-w-[220px] truncate text-gray-800">{i.productId?.name || 'Produto removido'}</span>
                                                            <b className="text-gray-900">{describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType)}</b>
                                                            <span className="text-xs text-gray-500">estoque: {p ? `${p.quantity} ${p.unit}` : '—'}</span>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    </label>
                                    <div className="flex gap-2 lg:flex-col lg:w-40">
                                        <Button variant="success" className="flex-1" loading={processando === o.id} icon={<IconCheck className="h-4 w-4" />} onClick={() => decidir(o, OrderStatus.Authorized)}>Autorizar</Button>
                                        <Button variant="ghost" className="flex-1 text-red-600 hover:bg-red-50" icon={<IconX className="h-4 w-4" />} onClick={() => setNegando(o)}>Negar</Button>
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Modal isOpen={!!negando} onClose={() => setNegando(null)} size="sm" title="Negar pedido?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNegando(null)}>Voltar</Button>
                    <Button variant="danger" onClick={async () => { if (negando) { await decidir(negando, OrderStatus.Denied); setNegando(null); } }}>Negar</Button></div>}>
                <p className="text-sm text-gray-600">O pedido <b>#{negando && shortId(negando.id)}</b> de <b>{negando?.sectorId?.name}</b> será negado e o estoque não será alterado.</p>
            </Modal>
        </div>
    );
};

const Home: React.FC<HomeProps> = (props) => {
    const { user } = useAuth();
    // O painel segue a PERMISSÃO do usuário, não mais o papel "Admin"
    if (hasPermission(user as any, PERMISSIONS.ORDER_APPROVE as any) && !hasPermission(user as any, PERMISSIONS.PRODUCT_WRITE as any)) {
        return <ApproverHome {...props} />;   // perfil Aprovador: fila de decisões
    }
    if (hasPermission(user as any, PERMISSIONS.ORDER_READ_ALL as any)) return <AdminHome {...props} />;
    return <OperatorHome {...props} />;
};

export default Home;
