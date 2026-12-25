import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { OrderStatus, Order } from '../types';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { PieChart } from '../components/ui/PieChart';
import { BarChart } from '../components/ui/BarChart';
import { StatCard, EmptyState, Spinner } from '../components/ui/Common';
import { IconBox, IconClipboard, IconAlert, IconBuilding, IconEdit, IconCart, IconCheck, IconX, IconArrowUp, IconArrowDown, IconChevronRight, IconClock } from '../components/ui/Icons';
import { brl, dateTimeBR, plural } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { describeItem, describeStock, qtyUnit, toPackQty, saiuDoEstoque, dataDaSaida, stockEquivalent } from '../lib/units';
import { listPurchaseRequests } from '../lib/api';
import { orderNo, shortItems } from '../lib/orders';
import { stockStatus, minStockOf } from '../lib/stock';
import { UnitType } from '../types';
import { RECENT_ORDER_DAYS } from '../hooks/useData';

interface HomeProps { setActiveView: (view: string) => void; cartCount?: number; }

const statusVariant = (s: OrderStatus) => (s === OrderStatus.Pending ? 'warning' : s === OrderStatus.Authorized ? 'success' : s === OrderStatus.Cancelled ? 'secondary' : 'danger');
/** "2 para autorizar · 1 a comprar" */
export const resumoCompras = (lista: { status: string }[]) => {
    const n = (s: string) => lista.filter((x) => x.status === s).length;
    const partes = [[n('Pendente'), 'para autorizar'], [n('Aprovada'), 'a comprar'], [n('Comprada'), 'a caminho'], [n('Chegou'), 'para retirar']]
        .filter(([q]) => q).map(([q, texto]) => `${q} ${texto}`);
    return partes.join(' · ') || 'Nenhuma em aberto';
};
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
/** Abre a tela de pedidos já com este pedido aberto. */
const openOrder = (setActiveView: HomeProps['setActiveView'], o: Order) => setActiveView(`orders?pedido=${o.id}`);

const OrderRow: React.FC<{ order: Order; onClick: () => void }> = ({ order, onClick }) => (
    <li>
        <button onClick={onClick} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-gray-50" aria-label={`Abrir pedido ${orderNo(order)}`}>
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900">Pedido {orderNo(order)} <span className="font-normal text-gray-600">· {order.sectorId?.name || 'Setor removido'}</span></p>
                <p className="text-xs text-gray-600">{dateTimeBR(order.createdAt)} · {plural(order.items.length, 'item', 'itens')}{order.createdBy?.name ? ` · ${order.createdBy.name}` : order.requesterName ? ` · ${order.requesterName}` : ''}</p>
            </div>
            <Badge variant={statusVariant(order.status)}>{order.status}</Badge>
            <IconChevronRight className="h-4 w-4 text-gray-500" />
        </button>
    </li>
);

/** Solicitações de compra que ainda não terminaram (nem retiradas, nem recusadas, nem canceladas). */
const useSolicitacoesEmAberto = () => {
    const { lastSync } = useData();
    const [lista, setLista] = useState<{ status: string }[] | null>(null);
    const [falhou, setFalhou] = useState(false);
    useEffect(() => {
        let ativo = true;
        listPurchaseRequests('Pendente,Aprovada,Comprada,Chegou')
            .then((l) => { if (ativo) { setLista(l); setFalhou(false); } })
            .catch(() => { if (ativo) setFalhou(true); });
        return () => { ativo = false; };
    }, [lastSync]);
    return { lista, falhou };
};

const AdminHome: React.FC<HomeProps> = ({ setActiveView }) => {
    const { user } = useAuth();
    const { products, orders, patrimonies, patrimonyLocations, productPriceStats, settings, updateSettings, isReady } = useData();
    const podeAjustarLimite = hasPermission(user as any, PERMISSIONS.PRODUCT_WRITE as any);
    const [modal, setModal] = useState(false);
    const [draft, setDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const threshold = settings.lowStockDefault;
    const compras = useSolicitacoesEmAberto();

    const active = useMemo(() => products.filter((p) => p.isActive !== false), [products]);
    const pending = useMemo(() => orders.filter((o) => o.status === OrderStatus.Pending), [orders]);
    // Mesma regra da tela Produtos e da lista de compras (ponto de reposição do produto ou limite padrão)
    const { low, out } = useMemo(() => {
        const low = active.filter((p) => stockStatus(p, threshold) === 'low');
        const out = active.filter((p) => stockStatus(p, threshold) === 'out');
        return { low, out };
    }, [active, threshold]);
    const toRestock = useMemo(() => [...out, ...[...low].sort((a, b) => a.quantity - b.quantity)], [out, low]);
    const stockValue = useMemo(() => active.reduce((s, p) => s + (productPriceStats.get(p.id)?.averagePrice ?? p.price ?? 0) * stockEquivalent(p), 0), [active, productPriceStats]);

    // Mesmo período sempre (os pedidos mais antigos só são baixados sob demanda)
    const statusData = useMemo(() => {
        const since = Date.now() - RECENT_ORDER_DAYS * 864e5;
        const recent = orders.filter((o) => new Date(o.createdAt).getTime() >= since);
        return [
            { label: OrderStatus.Pending, value: pending.length, color: '#f59e0b' },
            { label: OrderStatus.Authorized, value: recent.filter((o) => o.status === OrderStatus.Authorized).length, color: '#10b981' },
            { label: OrderStatus.Denied, value: recent.filter((o) => o.status === OrderStatus.Denied).length, color: '#f43f5e' },
        ];
    }, [orders, pending]);

    // Mais retirados em VALOR (R$): caixas, unidades e pacotes não se comparam em quantidade
    const top30 = useMemo(() => {
        const since = Date.now() - 30 * 864e5;
        const acc = new Map<string, { label: string; value: number; qty: number; unit: string }>();
        const add = (i: Order['items'][number], sign: number) => {
            const p = i.productId as any;
            const id = p?.id;
            if (!id) return;
            const packQty = toPackQty(p, i.quantity, (i.unitType || 'pack') as UnitType) * sign;
            const cur = acc.get(id) || { label: p.name, value: 0, qty: 0, unit: p.unit };
            cur.qty += packQty;
            cur.value += packQty * (p.price || 0);
            acc.set(id, cur);
        };
        for (const o of orders) {
            // Pedido com reserva só sai do estoque na entrega
            if (!saiuDoEstoque(o) || dataDaSaida(o).getTime() < since) continue;
            o.items.forEach((i) => add(i, 1));
        }
        // desconta devoluções (material que voltou ao estoque)
        for (const o of orders) for (const r of o.returns || []) {
            if (new Date(r.returnedAt).getTime() >= since) r.items.forEach((i) => add(i as any, -1));
        }
        return Array.from(acc.values())
            .filter((x) => x.qty > 0)
            .map((x) => ({ label: x.label, value: Math.round(x.value * 100) / 100, hint: qtyUnit(Math.round(x.qty * 100) / 100, x.unit) }))
            .sort((a, b) => b.value - a.value).slice(0, 6);
    }, [orders]);

    const priceVariations = useMemo(() => {
        const names = new Map(products.map((p) => [p.id, p.name]));
        return Array.from(productPriceStats.entries())
            .map(([id, s]) => ({ id, name: names.get(id) || 'Desconhecido', ...s }))
            .filter((x) => x.averagePrice > 0 && Math.abs(x.priceChangePercentage) > 0.1)
            .sort((a, b) => Math.abs(b.priceChangePercentage) - Math.abs(a.priceChangePercentage))
            .slice(0, 8);
    }, [productPriceStats, products]);

    const saveThreshold = async () => {
        const n = parseInt(draft, 10);
        if (isNaN(n) || n < 0) { toast.error('Informe um número igual ou maior que zero.'); return; }
        setSaving(true);
        try {
            await updateSettings({ lowStockDefault: n });
            toast.success('Limite padrão atualizado para todos os computadores.');
            setModal(false);
        } catch { /* mensagem já exibida */ } finally { setSaving(false); }
    };

    const goProducts = (filter: 'low' | 'out' | 'all') => { sessionStorage.setItem('gap-products-stock', filter); setActiveView('products'); };
    const patrimonioPronto = isReady(['patrimonies', 'patrimonyLocations']);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-gray-900">Painel administrativo</h1>
                <p className="text-sm text-gray-500">Visão geral do almoxarifado e patrimônio do Colégio Americano Batista.</p>
            </div>

            {pending.length > 0 && (
                <button onClick={() => setActiveView('orders')} className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-left hover:bg-amber-100 transition-colors">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><IconClipboard /></span>
                    <span className="flex-1">
                        <span className="block font-bold text-amber-800">{pending.length === 1 ? '1 pedido aguardando autorização' : `${pending.length} pedidos aguardando autorização`}</span>
                        <span className="block text-sm text-amber-800">Clique para revisar, autorizar e imprimir o comprovante de retirada.</span>
                    </span>
                    <IconChevronRight className="text-amber-700" />
                </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <StatCard title="Produtos ativos" value={active.length} description={`Estoque avaliado em ${brl(stockValue)}`} icon={<IconBox />} onClick={() => goProducts('all')} />
                <StatCard title="Pedidos pendentes" value={pending.length} description="Aguardando autorização" icon={<IconClipboard />} tone="amber" onClick={() => setActiveView('orders')} />
                <StatCard title="Solicitações de compra" value={compras.lista ? compras.lista.length : compras.falhou ? '—' : '…'}
                    description={compras.lista ? resumoCompras(compras.lista) : compras.falhou ? 'Não foi possível consultar' : 'Carregando...'}
                    icon={<IconCart />} tone="indigo" onClick={() => setActiveView('purchase-requests')} />
                <StatCard title="Estoque baixo" value={low.length} icon={<IconAlert />} tone="rose" onClick={() => goProducts('low')}
                    description={<>No ponto de reposição{out.length ? <> · <b className="whitespace-nowrap text-rose-700">{out.length} sem estoque</b></> : null}</>}
                    action={podeAjustarLimite ? (
                        <button type="button" title="Alterar o limite padrão" aria-label="Alterar o limite padrão de estoque baixo"
                            onClick={() => { setDraft(String(threshold)); setModal(true); }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-primary-700">
                            <IconEdit className="h-4 w-4" />
                        </button>
                    ) : undefined} />
                <StatCard title="Bens patrimoniais" value={patrimonioPronto ? patrimonies.length.toLocaleString('pt-BR') : '…'}
                    description={patrimonioPronto ? plural(patrimonyLocations.length, 'local cadastrado', 'locais cadastrados') : 'Carregando...'} icon={<IconBuilding />} tone="indigo" onClick={() => setActiveView('patrimony')} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <PieChart title={`Pedidos por status (últimos ${RECENT_ORDER_DAYS} dias)`} data={statusData} />
                <BarChart title="Mais retirados (últimos 30 dias)" subtitle="Em valor (custo), descontadas as devoluções" data={top30} format={(v) => brl(v)}
                    emptyText="Nenhum pedido autorizado nos últimos 30 dias." />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                    <CardHeader title="Pedidos pendentes" subtitle="Mais antigos primeiro" actions={<Button size="sm" variant="ghost" onClick={() => setActiveView('orders')}>Ver todos</Button>} />
                    {pending.length ? (
                        <ul className="divide-y divide-gray-100">
                            {[...pending].reverse().slice(0, 8).map((o) => <OrderRow key={o.id} order={o} onClick={() => openOrder(setActiveView, o)} />)}
                        </ul>
                    ) : <EmptyState title="Tudo em dia" description="Nenhum pedido aguardando autorização." icon={<IconCheck className="h-7 w-7" />} />}
                </Card>
                <Card>
                    <CardHeader title="Produtos para repor" subtitle={`Zerados ou no ponto de reposição (geral: ${threshold})`} actions={<Button size="sm" variant="ghost" onClick={() => goProducts('low')}>Ver produtos</Button>} />
                    {toRestock.length ? (
                        <ul className="divide-y divide-gray-100">
                            {toRestock.slice(0, 10).map((p) => (
                                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm text-gray-800">{p.name}</span>
                                        <span className="block text-xs text-gray-600">repor em: {qtyUnit(minStockOf(p, threshold), p.unit)}</span>
                                    </span>
                                    <span className={`chip shrink-0 normal-case tracking-normal ${p.quantity === 0 && !p.looseQuantity ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{describeStock(p)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : <EmptyState title="Estoque saudável" description="Nenhum produto zerado ou no ponto de reposição." icon={<IconCheck className="h-7 w-7" />} />}
                </Card>
            </div>

            <Card>
                <CardHeader title="Variação de preços de compra" subtitle="Último preço pago comparado ao custo médio das notas fiscais" />
                {!isReady(['productEntries']) ? <Spinner label="Carregando notas fiscais..." /> : priceVariations.length ? (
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
                                            <td className={`text-right font-bold ${up ? 'text-rose-700' : 'text-emerald-700'}`}>
                                                <span className="inline-flex items-center gap-1">{up ? <IconArrowUp className="h-4 w-4" /> : <IconArrowDown className="h-4 w-4" />}{x.priceChangePercentage.toFixed(1).replace('.', ',')}%</span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : <EmptyState title="Sem variações relevantes" description="O histórico de notas fiscais ainda não mostra mudanças de preço." />}
            </Card>

            <Modal isOpen={modal} onClose={() => setModal(false)} title="Limite padrão de estoque baixo" size="sm"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setModal(false)} disabled={saving}>Cancelar</Button><Button onClick={saveThreshold} loading={saving}>Salvar</Button></div>}>
                <div className="space-y-3">
                    <Input id="low-stock-default" label="Alertar quando o estoque chegar a:" type="number" min="0" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus
                        hint="Vale para os produtos sem ponto de reposição próprio, aqui e na lista de compras. Use 0 para não alertar." />
                    <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                        Dica: produtos que saem em ritmos diferentes merecem limites diferentes — defina o <b>ponto de reposição</b> no cadastro de cada produto (Produtos → Editar).
                        O limite fica salvo no servidor e vale para todos os computadores.
                    </p>
                </div>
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
    const deniedMonth = mine.filter((o) => o.status === OrderStatus.Denied && new Date(o.createdAt).getTime() >= monthStart);

    return (
        <div className="space-y-6">
            <div className="overflow-hidden rounded-xl border border-gray-200 border-l-4 border-l-primary-600 bg-white p-5 sm:p-6 text-gray-900">
                <p className="text-sm font-medium text-gray-500">{greeting()},</p>
                <h1 className="text-xl sm:text-2xl font-semibold">{user?.name?.split(' ')[0]} 👋</h1>
                <p className="mt-2 max-w-xl text-gray-600">Precisa de material? Monte seu pedido em poucos cliques. Enquanto o pedido estiver <b>pendente</b>, você ainda pode adicionar itens nele.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                    <Button size="lg" icon={<IconCart />} onClick={() => setActiveView('new-order')}>
                        {cartCount ? `Continuar pedido (${cartCount} ${cartCount === 1 ? 'item' : 'itens'})` : 'Fazer novo pedido'}
                    </Button>
                    <Button size="lg" variant="outline" onClick={() => setActiveView('orders')}>Ver meus pedidos</Button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard title="Aguardando" value={pending.length} description="Pedidos pendentes" icon={<IconClipboard />} tone="amber" onClick={() => setActiveView('orders')} />
                <StatCard title="Autorizados no mês" value={authorizedMonth.length} description="Prontos / retirados" icon={<IconCheck />} tone="emerald" onClick={() => setActiveView('orders')} />
                <StatCard title="Negados no mês" value={deniedMonth.length} description="Fale com o almoxarifado se tiver dúvida" icon={<IconX />} tone="rose" onClick={() => setActiveView('orders')} />
            </div>

            <Card>
                <CardHeader title="Meus últimos pedidos" actions={<Button size="sm" variant="ghost" onClick={() => setActiveView('orders')}>Ver todos</Button>} />
                {mine.length ? (
                    <ul className="divide-y divide-gray-100">{mine.slice(0, 6).map((o) => <OrderRow key={o.id} order={o} onClick={() => openOrder(setActiveView, o)} />)}</ul>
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

    const decidir = async (o: Order, status: OrderStatus) => {
        setProcessando(o.id);
        try {
            await updateOrderStatus(o.id, status);
            toast.success(status === OrderStatus.Authorized ? `Pedido ${orderNo(o)} autorizado.` : `Pedido ${orderNo(o)} negado.`);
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
        toast.success(`${ok} de ${plural(lista.length, 'pedido autorizado', 'pedidos autorizados')}.`);
    };

    const idadeEmHoras = (o: Order) => Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 3600000);

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-gray-900">Aprovações</h1>
                    <p className="text-sm text-gray-500">Olá, {user?.name?.split(' ')[0]}. Estes pedidos aguardam a sua decisão.</p>
                </div>
                {selecionados.size > 0 && (
                    <Button variant="success" loading={processando === 'lote'} icon={<IconCheck />} onClick={autorizarSelecionados}>
                        Autorizar {plural(selecionados.size, 'selecionado', 'selecionados')}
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
                        const alerta = shortItems(o, estoque).length > 0;
                        const horas = idadeEmHoras(o);
                        return (
                            <Card key={o.id} className={`p-4 sm:p-5 ${horas >= 48 ? 'border-l-4 border-l-rose-400' : ''}`}>
                                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                                    <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                                        <input type="checkbox" className="mt-1 h-5 w-5 accent-primary-600" checked={selecionados.has(o.id)}
                                            onChange={() => setSelecionados((prev) => { const n = new Set(prev); n.has(o.id) ? n.delete(o.id) : n.add(o.id); return n; })}
                                            aria-label={`Selecionar pedido ${orderNo(o)}`} />
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-black text-gray-900">{orderNo(o)}</span>
                                                <span className="text-sm font-semibold text-gray-700">{o.sectorId?.name || 'Setor removido'}</span>
                                                {horas >= 48 && <Badge variant="danger">{horas}h de espera</Badge>}
                                                {o.origin === 'qr' && <Badge variant="info">Via QR do setor</Badge>}
                                                {alerta && <Badge variant="warning">Estoque insuficiente</Badge>}
                                            </div>
                                            <p className="text-xs text-gray-600">
                                                {dateTimeBR(o.createdAt)} · solicitado por <b className="text-gray-800">{o.createdBy?.name || o.requesterName || '—'}</b>
                                                {o.requesterContact ? ` · ${o.requesterContact}` : ''}
                                            </p>
                                            {o.comments && <p className="mt-1 text-sm italic text-gray-700">“{o.comments}”</p>}
                                            <ul className="mt-2 flex flex-wrap gap-2">
                                                {o.items.map((i, k) => {
                                                    const p = i.productId && estoque.get(i.productId.id);
                                                    return (
                                                        <li key={k} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-sm">
                                                            <span className="max-w-[220px] truncate text-gray-800">{i.productId?.name || 'Produto removido'}</span>
                                                            <b className="text-gray-900">{describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType)}</b>
                                                            <span className="text-xs text-gray-600">estoque: {p ? describeStock(p) : '—'}</span>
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
                <p className="text-sm text-gray-700">O pedido <b>{orderNo(negando)}</b> de <b>{negando?.sectorId?.name}</b> será negado e o estoque não será alterado.</p>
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
