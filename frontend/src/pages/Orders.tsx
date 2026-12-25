import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { OrderStatus, Order, UnitType, Product } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { PageHeader, EmptyState, Segmented, useDebounced } from '../components/ui/Common';
import { IconClipboard, IconEdit, IconPrint, IconCheck, IconX, IconSearch, IconCart, IconClock, IconBuilding, IconAlert, IconPlus } from '../components/ui/Icons';
import { ProductPicker, CartLine, PickerItem } from '../components/orders/ProductPicker';
import { ReturnModal } from '../components/orders/ReturnModal';
import { repetirPedido } from '../lib/repeatOrder';
import { linkWhatsappPedido } from '../lib/whatsapp';
import { DeliveryModal } from '../components/orders/DeliveryModal';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { returnStatus } from '../lib/returns';
import { IconRefresh } from '../components/ui/Icons';
import { brl, dateTimeBR, shortId, normalize, plural } from '../lib/format';
import { orderNo, shortItems } from '../lib/orders';
import { takeQueryParam } from '../lib/router';
import { RECENT_ORDER_DAYS } from '../hooks/useData';
import { describeItem, unitPrice, toPackQty, describeStock } from '../lib/units';
import { printHtml, reportHeader, htmlTable, escapeHtml } from '../lib/print';
import { pendenteDeEntrega, consolidarPendentes, diasAguardando } from '../lib/pendingDelivery';

import { ValidityHint } from '../components/ValidityHint';
const statusVariant = (s: OrderStatus) => (s === OrderStatus.Pending ? 'warning' : s === OrderStatus.Authorized ? 'success' : s === OrderStatus.Cancelled ? 'secondary' : 'danger');
const keyOf = (i: { productId: string; unitType?: UnitType }) => `${i.productId}|${i.unitType || 'pack'}`;

/* ─────────────────────────── Editar / adicionar itens ─────────────────────────── */
const EditItemsModal: React.FC<{ order: Order | null; startAdding: boolean; onClose: () => void }> = ({ order, startAdding, onClose }) => {
    const { products, categories, updateOrderItems, addOrderItems } = useData();
    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const original = useMemo<PickerItem[]>(() => (order?.items || [])
        .filter((i) => i.productId)
        .map((i) => ({ productId: i.productId.id, quantity: i.quantity, unitType: (i.unitType || 'pack') as UnitType })), [order]);
    const [existing, setExisting] = useState<PickerItem[]>(original);
    const [added, setAdded] = useState<PickerItem[]>([]);
    const [showPicker, setShowPicker] = useState(startAdding);
    const [saving, setSaving] = useState(false);

    React.useEffect(() => { setExisting(original); setAdded([]); setShowPicker(startAdding); }, [original, startAdding]);
    if (!order) return null;

    const existingChanged = JSON.stringify(existing) !== JSON.stringify(original);
    const onAdd = (productId: string, unitType: UnitType, quantity: number) => {
        setAdded((prev) => {
            const found = prev.find((i) => keyOf(i) === `${productId}|${unitType}`);
            return found ? prev.map((i) => (i === found ? { ...i, quantity: i.quantity + quantity } : i)) : [...prev, { productId, unitType, quantity }];
        });
    };
    const change = (list: 'e' | 'a', key: string, q: number) => {
        const set = list === 'e' ? setExisting : setAdded;
        set((prev) => (q <= 0 ? prev.filter((i) => keyOf(i) !== key) : prev.map((i) => (keyOf(i) === key ? { ...i, quantity: q } : i))));
    };

    const save = async () => {
        if (!existing.length && !added.length) { toast.error('O pedido precisa ter pelo menos um item.'); return; }
        setSaving(true);
        try {
            if (!existingChanged && added.length) {
                await addOrderItems(order.id, added); // apenas acrescenta (não sobrescreve alterações de outra pessoa)
                toast.success(`${plural(added.length, 'item adicionado', 'itens adicionados')} ao pedido ${orderNo(order)}.`);
            } else {
                await updateOrderItems(order.id, [...existing, ...added]);
                toast.success('Pedido atualizado.');
            }
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal isOpen={!!order} onClose={onClose} size="lg" title={`Itens do pedido ${orderNo(order)}`} subtitle={`${order.sectorId?.name || ''} · enquanto estiver pendente, dá para adicionar, ajustar ou remover itens`}
            footer={
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-600">{plural(existing.length + added.length, 'item', 'itens')}{added.length ? ` · ${plural(added.length, 'novo', 'novos')}` : ''}</span>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
                        <Button onClick={save} loading={saving} disabled={!existingChanged && !added.length} icon={<IconCheck className="h-4 w-4" />}>Salvar alterações</Button>
                    </div>
                </div>
            }>
            <div className="space-y-5">
                <section>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Itens do pedido</h4>
                    <div className="space-y-2">
                        {existing.map((i) => <CartLine key={keyOf(i)} product={productById.get(i.productId)} item={i} onChange={(q) => change('e', keyOf(i), q)} onRemove={() => change('e', keyOf(i), 0)} disabled={saving} />)}
                        {!existing.length && <p className="text-sm text-gray-500">Todos os itens originais foram removidos.</p>}
                    </div>
                </section>
                {added.length > 0 && (
                    <section>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-600">Novos itens</h4>
                        <div className="space-y-2">
                            {added.map((i) => <CartLine key={keyOf(i)} product={productById.get(i.productId)} item={i} onChange={(q) => change('a', keyOf(i), q)} onRemove={() => change('a', keyOf(i), 0)} disabled={saving} />)}
                        </div>
                    </section>
                )}
                {showPicker ? (
                    <section className="rounded-2xl border border-dashed border-primary-300 bg-primary-50/40 p-3">
                        <div className="mb-2 flex items-center justify-between">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-primary-700">Adicionar produtos</h4>
                            <Button size="sm" variant="ghost" onClick={() => setShowPicker(false)}>Ocultar</Button>
                        </div>
                        <ProductPicker compact products={products} categories={categories} selected={[...existing, ...added]} onAdd={onAdd} />
                    </section>
                ) : (
                    <Button variant="outline" className="w-full" icon={<IconPlus className="h-4 w-4" />} onClick={() => setShowPicker(true)}>Adicionar novos itens</Button>
                )}
            </div>
        </Modal>
    );
};

/* ─────────────────────────── Comprovante / autorização ─────────────────────────── */
const lineInfo = (order: Order) => order.items.map((i) => {
    const p = i.productId as Product | undefined;
    const u = (i.unitType || 'pack') as UnitType;
    const price = unitPrice(p, u);
    return { p, u, qty: i.quantity, label: describeItem(p, i.quantity, u), price, total: price * i.quantity, packQty: toPackQty(p, i.quantity, u) };
});

const printReceipt = (order: Order, operatorName: string) => {
    const lines = lineInfo(order);
    const total = lines.reduce((s, l) => s + l.total, 0);
    const rows = lines.map((l) => [
        `${l.p?.name || 'Produto removido'}${l.u === 'fraction' ? ` (retirada parcial de ${l.p?.unit})` : ''}`,
        String(l.qty), l.u === 'fraction' ? l.p?.fractionUnit || '' : l.p?.unit || '', brl(l.price, 4), brl(l.total),
    ]);
    printHtml({
        title: `Comprovante de retirada — Pedido ${orderNo(order)}`,
        bodyHtml: `${reportHeader('Comprovante de Retirada de Material', `Pedido ${orderNo(order)} · ${order.status}`)}
        <div class="kpis">
          <div class="kpi"><small>Setor solicitante</small><strong>${escapeHtml(order.sectorId?.name || '-')}</strong></div>
          <div class="kpi"><small>Solicitado por</small><strong>${escapeHtml(order.createdBy?.name || order.requesterName || '-')}</strong></div>
          <div class="kpi"><small>Data do pedido</small><strong>${dateTimeBR(order.createdAt)}</strong></div>
          <div class="kpi"><small>Autorização</small><strong>${order.authorizedAt ? dateTimeBR(order.authorizedAt) : '—'}</strong></div>
        </div>
        ${order.comments ? `<p><b>Observações:</b> ${escapeHtml(order.comments)}</p>` : ''}
        ${htmlTable(['Produto', 'Qtd.', 'Unidade', 'Preço unit.', 'Total'], rows, { align: ['l', 'r', 'c', 'r', 'r'], footer: ['', '', '', 'Valor estimado', brl(total)] })}
        ${(order.returns || []).length ? `<h2>Devoluções ao almoxarifado</h2>${htmlTable(['Data', 'Produto', 'Quantidade devolvida', 'Motivo', 'Recebido por'],
            (order.returns || []).flatMap((r) => r.items.map((i) => [dateTimeBR(r.returnedAt), (i.productId as any)?.name || 'Produto removido', describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType), r.reason || '-', r.registeredBy?.name || '-'])),
            { align: ['l', 'l', 'r', 'l', 'l'] })}` : ''}
        ${order.receipt?.confirmedAt
            ? `<p style="margin-top:14px;border:1px solid #16a34a;background:#f0fdf4;padding:8px;border-radius:6px;font-size:9pt">
                 <b>Recebimento confirmado digitalmente</b> por ${escapeHtml(order.receipt.confirmedByName)} em ${dateTimeBR(order.receipt.confirmedAt)}
                 ${order.receipt.method === 'qr' ? '(confirmado no celular)' : order.receipt.method === 'assinatura' ? '(assinatura na tela)' : '(no balcão)'} ·
                 entregue por ${escapeHtml(order.deliveredBy?.name || operatorName)}. Não é necessária assinatura em papel.
               </p>${order.receipt.signature ? `<img src="${order.receipt.signature}" style="height:60px;margin-top:6px"/>` : ''}`
            : `<div class="sign"><div>Solicitante (recebido por)</div><div>Almoxarifado (entregue por: ${escapeHtml(operatorName)})</div><div>Gerente Administrativa e Financeira</div></div>`}`,
    });
};

const PRINT_KEY = 'gap-print-on-authorize';

const ReceiptModal: React.FC<{ order: Order | null; onClose: () => void; onEditItems?: (o: Order) => void }> = ({ order, onClose, onEditItems }) => {
    const { user } = useAuth();
    const { updateOrderStatus, products } = useData();
    const [confirming, setConfirming] = useState(false);
    // Lembra a escolha de imprimir junto com a autorização (um botão só, em vez de dois verdes iguais)
    const [printToo, setPrintToo] = useState(() => localStorage.getItem(PRINT_KEY) !== 'false');
    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    if (!order) return null;
    const canAuthorize = hasPermission(user as any, PERMISSIONS.ORDER_APPROVE as any) && order.status === OrderStatus.Pending;
    const canEdit = order.status === OrderStatus.Pending && hasPermission(user as any, PERMISSIONS.ORDER_EDIT_ITEMS as any);
    const lines = lineInfo(order);
    const total = lines.reduce((s, l) => s + l.total, 0);
    const faltando = order.status === OrderStatus.Pending ? shortItems(order, productById) : [];
    const faltandoIds = new Set(faltando.map((i) => i.productId?.id));

    const authorize = async () => {
        localStorage.setItem(PRINT_KEY, String(printToo));
        setConfirming(true);
        try {
            await updateOrderStatus(order.id, OrderStatus.Authorized);
            toast.success(`Pedido ${orderNo(order)} autorizado. O material fica reservado e sai do estoque na entrega.`);
            if (printToo) printReceipt({ ...order, status: OrderStatus.Authorized, authorizedAt: new Date() }, user?.name || '');
            onClose();
        } catch { /* mensagem já exibida */ } finally {
            setConfirming(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} size="lg" title={canAuthorize ? `Autorizar pedido ${orderNo(order)}` : `Pedido ${orderNo(order)}`}
            subtitle={`${order.sectorId?.name || ''} · ${order.createdBy?.name || order.requesterName || ''} · ${dateTimeBR(order.createdAt)}`}
            footer={
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {canAuthorize && (
                        <label className="mr-auto flex items-center gap-2 text-sm text-gray-700 select-none">
                            <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={printToo} onChange={(e) => setPrintToo(e.target.checked)} />
                            Imprimir o comprovante ao autorizar
                        </label>
                    )}
                    <Button variant="secondary" onClick={onClose} disabled={confirming}>Fechar</Button>
                    {!canAuthorize && <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => printReceipt(order, user?.name || '')}>Imprimir</Button>}
                    {canAuthorize && <Button variant="success" loading={confirming} disabled={faltando.length > 0} icon={<IconCheck className="h-4 w-4" />} onClick={authorize}>Autorizar</Button>}
                </div>
            }>
            {faltando.length > 0 && (
                <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <IconAlert className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                        <p className="font-bold">Estoque insuficiente para {plural(faltando.length, 'item', 'itens')} (marcados abaixo).</p>
                        <p>Ajuste as quantidades{canEdit && onEditItems ? '' : ' na tela de pedidos'}, registre a entrada da nota fiscal ou negue o pedido.</p>
                        {canEdit && onEditItems && <Button size="sm" variant="outline" className="mt-2" icon={<IconEdit className="h-4 w-4" />} onClick={() => onEditItems(order)}>Editar itens</Button>}
                    </div>
                </div>
            )}
            {order.comments && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"><b>Obs.:</b> {order.comments}</p>}
            <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="table-base">
                    <thead><tr><th>Produto</th><th className="!text-right">Qtd.</th><th className="!text-right">Estoque atual</th><th className="!text-right">Total</th></tr></thead>
                    <tbody>
                        {lines.map((l, idx) => {
                            const atual = (l.p && productById.get(l.p.id)) || l.p;
                            const short = !!l.p && faltandoIds.has(l.p.id);
                            return (
                                <tr key={idx}>
                                    <td><p className="font-medium text-gray-900">{l.p?.name || 'Produto removido'}</p>{l.u === 'fraction' && <p className="text-xs text-primary-700">Retirada parcial: 1 {l.p?.unit} = {l.p?.unitsPerPack} {l.p?.fractionUnit}</p>}</td>
                                    <td className="text-right font-bold">{l.label}</td>
                                    <td className={`text-right ${short ? 'font-bold text-rose-700' : ''}`}>{atual ? describeStock(atual as Product) : '—'}{short && <span className="sr-only"> (insuficiente)</span>}{short ? ' ⚠' : ''}</td>
                                    <td className="text-right">{brl(l.total)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot><tr><td colSpan={3} className="text-right font-bold">Valor estimado</td><td className="text-right font-black">{brl(total)}</td></tr></tfoot>
                </table>
            </div>
            {(canAuthorize || (order.status === OrderStatus.Authorized && !order.stockReleasedAt)) && <ValidityHint productIds={order.items.map((i) => String(i.productId?.id || ''))} />}
            {canAuthorize && lines.some((l) => l.u === 'fraction') && (
                <p className="mt-3 text-xs text-gray-600">Nas retiradas parciais o sistema usa primeiro as unidades avulsas e abre uma nova embalagem somente se necessário.</p>
            )}
        </Modal>
    );
};

/** Mesma regra do servidor: retirado não se cancela; pendente, o dono ou quem gerencia; autorizado, só quem gerencia. */
const podeCancelar = (order: Order, user: any) => {
    const gestor = hasPermission(user, PERMISSIONS.ORDER_APPROVE as any) || hasPermission(user, PERMISSIONS.ORDER_DELETE as any);
    if (order.status === OrderStatus.Pending) return gestor || order.createdBy?.id === user?.id;
    return gestor && order.status === OrderStatus.Authorized && order.stockMode === 'reserva' && !order.stockReleasedAt && !order.deliveredAt;
};

/* ─────────────────────────── Página ─────────────────────────── */
interface OrdersProps {
    setActiveView?: (v: string) => void;
    /** Repetir pedido: coloca os itens no carrinho do novo pedido */
    onRepeat?: (itens: any[], setorId: string) => void;
}

const Orders: React.FC<OrdersProps> = ({ setActiveView, onRepeat }) => {
    const { user } = useAuth();
    const { orders, sectors, products, updateOrderStatus, cancelOrder, ordersComplete, loadAllOrders } = useData();
    const [loadingHistory, setLoadingHistory] = useState(false);
    const loadHistory = async () => { setLoadingHistory(true); try { await loadAllOrders(); } finally { setLoadingHistory(false); } };
    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    // Tudo por PERMISSÃO (antes era "é Admin?", o que impedia o Aprovador de aprovar)
    const podeAprovar = hasPermission(user as any, PERMISSIONS.ORDER_APPROVE as any);
    const podeVerTodos = hasPermission(user as any, PERMISSIONS.ORDER_READ_ALL as any);
    const podeDevolver = hasPermission(user as any, PERMISSIONS.ORDER_RETURN as any);
    const isAdmin = podeVerTodos;
    const [status, setStatus] = useState<'all' | 'entrega' | OrderStatus>(isAdmin ? OrderStatus.Pending : 'all');
    const [listaAberta, setListaAberta] = useState(true);
    const [search, setSearch] = useState('');
    const [sector, setSector] = useState('all');
    const [editing, setEditing] = useState<{ order: Order; adding: boolean } | null>(null);
    const [viewing, setViewing] = useState<Order | null>(null);
    const [denying, setDenying] = useState<Order | null>(null);
    const [denyReason, setDenyReason] = useState('');
    const [cancelling, setCancelling] = useState<Order | null>(null);
    const [cancelReason, setCancelReason] = useState('');
    const [returning, setReturning] = useState<Order | null>(null);
    const [delivering, setDelivering] = useState<Order | null>(null);
    const podeEntregar = hasPermission(user as any, PERMISSIONS.ORDER_DELIVER as any);
    const [undoing, setUndoing] = useState<{ order: Order; returnId: string } | null>(null);
    const { removeOrderReturn } = useData();
    const [busy, setBusy] = useState(false);
    const q = useDebounced(normalize(search), 200);

    // Link direto (?pedido=<id>), ex.: clique num pedido do Início — abre o pedido já na tela.
    // Se for um pedido antigo (fora dos últimos dias carregados), busca no histórico completo.
    const [deepLink, setDeepLink] = useState<string | null>(() => takeQueryParam('pedido'));
    useEffect(() => {
        if (!deepLink) return;
        const alvo = orders.find((o) => o.id === deepLink);
        if (alvo) { setViewing(alvo); setDeepLink(null); }
        else if (!ordersComplete) loadAllOrders().then((ok) => { if (!ok) setDeepLink(null); });
        else { toast.error('Pedido não encontrado. Ele pode ter sido excluído.'); setDeepLink(null); }
    }, [deepLink, orders, ordersComplete, loadAllOrders]);

    const mine = useMemo(() => (isAdmin ? orders : orders.filter((o) => o.createdBy?.id === user?.id)), [orders, isAdmin, user]);
    const counts = useMemo(() => ({
        all: mine.length,
        [OrderStatus.Pending]: mine.filter((o) => o.status === OrderStatus.Pending).length,
        entrega: mine.filter(pendenteDeEntrega).length,
        [OrderStatus.Authorized]: mine.filter((o) => o.status === OrderStatus.Authorized).length,
        [OrderStatus.Denied]: mine.filter((o) => o.status === OrderStatus.Denied).length,
        [OrderStatus.Cancelled]: mine.filter((o) => o.status === OrderStatus.Cancelled).length,
    }), [mine]);

    const filtered = useMemo(() => {
        const list = mine.filter((o) => (status === 'all' || (status === 'entrega' ? pendenteDeEntrega(o) : o.status === status)) && (sector === 'all' || o.sectorId?.id === sector)
            && (!q || normalize(`${o.number || ''} #${o.number || ''} ${shortId(o.id)} ${o.sectorId?.name} ${o.createdBy?.name || o.requesterName || ''} ${o.comments} ${o.items.map((i) => i.productId?.name).join(' ')}`).includes(q)));
        // Pendentes: mais antigos primeiro (fila); demais: mais recentes primeiro
        return status === OrderStatus.Pending || status === 'entrega' ? [...list].reverse() : list;
    }, [mine, status, sector, q]);

    const pg = usePagination(filtered, 10, `${status}|${sector}|${q}`);
    // Lista de separação: tudo o que ainda precisa sair do almoxarifado, somado por produto
    const separacao = useMemo(() => (status === 'entrega' ? consolidarPendentes(filtered) : []), [status, filtered]);
    const imprimirSeparacao = () => printHtml({
        title: 'Lista de separação — pedidos a entregar',
        bodyHtml: `${reportHeader('Lista de separação', `${filtered.length} pedido(s) aguardando entrega · ${separacao.length} produto(s)${sector !== 'all' ? ` · setor: ${sectors.find((x) => x.id === sector)?.name || ''}` : ''}`)}
          ${htmlTable(['Produto', 'Quantidade a separar', 'Pedidos', 'Setores', 'Espera (dias)'],
            separacao.map((l) => [l.produto, l.quantidade, l.pedidos, l.setores.join(', '), l.maisAntigoDias]), { align: ['l', 'r', 'c', 'l', 'c'] })}
          <h2>Pedidos</h2>
          ${htmlTable(['Pedido', 'Setor', 'Solicitante', 'Autorizado em', 'Espera (dias)', 'Itens'],
            filtered.map((o) => [`#${shortId(o.id)}`, o.sectorId?.name || '-', o.createdBy?.name || (o as any).requesterName || '-', o.authorizedAt ? dateTimeBR(o.authorizedAt) : '-', diasAguardando(o),
              o.items.map((i) => `${i.productId?.name || 'Produto removido'} (${describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType)})`).join('; ')]), { align: ['l', 'l', 'l', 'l', 'c', 'l'] })}`,
    });

    const deny = async () => {
        if (!denying) return;
        setBusy(true);
        try { await updateOrderStatus(denying.id, OrderStatus.Denied, denyReason.trim() || undefined); toast.success(`Pedido ${orderNo(denying)} negado.`); setDenying(null); setDenyReason(''); } catch { /* erro já exibido */ } finally { setBusy(false); }
    };

    return (
        <div>
            <PageHeader title={isAdmin ? 'Pedidos' : 'Meus pedidos'} icon={<IconClipboard />}
                subtitle={isAdmin ? 'Autorize, ajuste e imprima os comprovantes de retirada.' : 'Acompanhe seus pedidos. Pedidos pendentes podem receber novos itens.'}
                actions={!isAdmin && setActiveView ? <Button icon={<IconCart className="h-4 w-4" />} onClick={() => setActiveView('new-order')}>Novo pedido</Button> : undefined} />

            <Card className="p-3 sm:p-4 mb-5">
                <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
                    <Segmented value={status} onChange={setStatus}
                        options={[
                            { value: OrderStatus.Pending, label: <>Pendentes <span className="ml-1 text-xs opacity-70">{counts[OrderStatus.Pending]}</span></> },
                            { value: 'entrega', label: <>A entregar <span className="ml-1 text-xs opacity-70">{counts.entrega}</span></> },
                            { value: OrderStatus.Authorized, label: <>Autorizados <span className="ml-1 text-xs opacity-70">{counts[OrderStatus.Authorized]}</span></> },
                            { value: OrderStatus.Denied, label: <>Negados <span className="ml-1 text-xs opacity-70">{counts[OrderStatus.Denied]}</span></> },
                            { value: OrderStatus.Cancelled, label: <>Cancelados <span className="ml-1 text-xs opacity-70">{counts[OrderStatus.Cancelled]}</span></> },
                            { value: 'all', label: <>Todos <span className="ml-1 text-xs opacity-70">{counts.all}</span></> },
                        ]} />
                    <Input containerClassName="flex-1" placeholder="Buscar por nº, setor, solicitante ou produto..." aria-label="Buscar pedido" value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} />
                    {isAdmin && (
                        <Select containerClassName="lg:w-56" value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Filtrar por setor">
                            <option value="all">Todos os setores</option>
                            {sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </Select>
                    )}
                </div>
            </Card>

            {status === 'entrega' && separacao.length > 0 && (
                <Card className="mb-5 border-l-4 border-l-sky-400">
                    <div className="flex flex-wrap items-center gap-3 p-4">
                        <div className="min-w-0 flex-1">
                            <p className="font-bold text-gray-900">Para separar e entregar: {separacao.length} produto(s) em {filtered.length} pedido(s)</p>
                            <p className="text-xs text-gray-500">Material já autorizado e reservado, ainda sem recebimento confirmado. Os pedidos mais antigos aparecem primeiro.</p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setListaAberta((v) => !v)}>{listaAberta ? 'Ocultar lista' : 'Ver lista de produtos'}</Button>
                        <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={imprimirSeparacao}>Imprimir lista de separação</Button>
                    </div>
                    {listaAberta && (
                        <div className="overflow-x-auto border-t border-gray-100">
                            <table className="table-base !table-fixed !w-full min-w-[640px]">
                                <colgroup><col /><col className="w-44" /><col className="w-24" /><col className="w-64" /></colgroup>
                                <thead><tr><th>Produto</th><th className="text-right">Quantidade</th><th className="text-center">Pedidos</th><th>Setores</th></tr></thead>
                                <tbody>
                                    {separacao.map((l) => (
                                        <tr key={l.chave}>
                                            <td className="font-medium text-gray-900"><span className="line-clamp-2 break-words">{l.produto}</span></td>
                                            <td className="text-right font-bold">{l.quantidade}</td>
                                            <td className="text-center">{l.pedidos}</td>
                                            <td className="text-xs text-gray-600"><span className="line-clamp-2">{l.setores.join(', ')}</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            )}

            {pg.pageItems.length === 0 ? (
                <Card>
                    {ordersComplete || status === 'entrega'
                        ? <EmptyState title={status === 'entrega' ? 'Nada aguardando entrega' : 'Nenhum pedido encontrado'} description={status === 'entrega' ? 'Todo material autorizado já foi recebido.' : 'Ajuste os filtros ou a busca.'} />
                        : <EmptyState title="Nenhum pedido encontrado" description={`A lista mostra os pedidos dos últimos ${RECENT_ORDER_DAYS} dias e todos os pendentes. Procurando um pedido mais antigo?`}
                            action={<Button variant="outline" loading={loadingHistory} icon={<IconClock className="h-4 w-4" />} onClick={loadHistory}>Buscar no histórico completo</Button>} />}
                </Card>
            ) : (
                <div className="space-y-4">
                    {pg.pageItems.map((order) => {
                        const pending = order.status === OrderStatus.Pending;
                        const own = order.createdBy?.id === user?.id;
                        const canEdit = pending && (hasPermission(user as any, PERMISSIONS.ORDER_EDIT_ITEMS as any) && (podeVerTodos || own));
                        const faltando = pending && isAdmin ? shortItems(order, productById).length : 0;
                        return (
                            <Card key={order.id} className={pending ? 'border-l-4 border-l-amber-400' : ''}>
                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 p-4 sm:p-5">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-lg font-black text-gray-900">{orderNo(order)}</p>
                                            <Badge variant={statusVariant(order.status)}>{order.status}</Badge>
                                            {order.itemsUpdatedAt && pending && <Badge variant="info">Itens atualizados</Badge>}
                                            {faltando > 0 && <Badge variant="danger"><IconAlert className="h-3 w-3" />Estoque insuficiente</Badge>}
                                            {order.receipt?.confirmedAt && <Badge variant="success">Recebido</Badge>}
                                            {order.deliveredAt && !order.receipt?.confirmedAt && <Badge variant="warning">Aguardando confirmação</Badge>}
                                            {order.status === OrderStatus.Authorized && order.stockMode === 'reserva' && !order.stockReleasedAt && (() => {
                                                const dias = Math.floor((Date.now() - new Date(order.authorizedAt || order.createdAt).getTime()) / 86400000);
                                                return <Badge variant={dias >= 7 ? 'danger' : 'info'}>Reservado · aguardando retirada{dias ? ` há ${dias} dia(s)` : ''}</Badge>;
                                            })()}
                                            {returnStatus(order) === 'partial' && <Badge variant="info">Devolução parcial</Badge>}
                                            {returnStatus(order) === 'total' && <Badge variant="indigo">Devolvido</Badge>}
                                        </div>
                                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700">
                                            <span className="inline-flex items-center gap-1"><IconBuilding className="h-4 w-4 text-gray-500" />{order.sectorId?.name || 'Setor removido'}</span>
                                            <span className="inline-flex items-center gap-1"><IconClock className="h-4 w-4 text-gray-500" />{dateTimeBR(order.createdAt)}</span>
                                            {isAdmin && <span>por <b className="text-gray-900">{order.createdBy?.name || order.requesterName || '-'}</b></span>}
                                            {order.origin === 'qr' && <Badge variant="info">Via QR do setor</Badge>}
                                            {order.requesterContact && <span className="text-xs text-gray-600">{order.requesterContact}</span>}
                                        </p>
                                        {order.authorizedAt && <p className="text-xs text-emerald-700">Autorizado em {dateTimeBR(order.authorizedAt)}{order.authorizedBy?.name ? ` por ${order.authorizedBy.name}` : ''}</p>}
                                        {order.deniedAt && <p className="text-xs text-rose-700">Negado em {dateTimeBR(order.deniedAt)}{order.deniedBy?.name ? ` por ${order.deniedBy.name}` : ''}</p>}
                                        {order.receipt?.confirmedAt && (
                                            <p className="text-xs font-semibold text-emerald-700">
                                                Recebido por {order.receipt.confirmedByName} em {dateTimeBR(order.receipt.confirmedAt)}
                                                {order.receipt.method === 'qr' ? ' (confirmado no celular)' : order.receipt.method === 'assinatura' ? ' (assinatura na tela)' : ' (no balcão)'}
                                            </p>
                                        )}
                                        {order.comments && <p className="text-sm text-gray-600 italic">“{order.comments}”</p>}
                                        {order.status === OrderStatus.Denied && (order as any).denialReason && <p className="text-sm font-medium text-rose-700">Motivo: {(order as any).denialReason}</p>}
                                        {order.status === OrderStatus.Cancelled && (
                                            <p className="text-sm text-gray-600">Cancelado{(order as any).cancelledBy?.name ? ` por ${(order as any).cancelledBy.name}` : ''}{(order as any).cancelledAt ? ` em ${dateTimeBR((order as any).cancelledAt)}` : ''}: {(order as any).cancelReason}</p>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-2 md:justify-end">
                                        {podeAprovar && pending && <Button variant="success" icon={<IconCheck className="h-4 w-4" />} onClick={() => setViewing(order)}>Autorizar</Button>}
                                        {/* Um botão só: o modal de itens permite adicionar, ajustar quantidades e remover */}
                                        {canEdit && (isAdmin
                                            ? <Button variant="outline" icon={<IconEdit className="h-4 w-4" />} onClick={() => setEditing({ order, adding: false })}>Editar itens</Button>
                                            : <Button variant="primary" icon={<IconPlus className="h-4 w-4" />} onClick={() => setEditing({ order, adding: true })}>Adicionar ou editar itens</Button>)}
                                        {podeAprovar && pending && <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" icon={<IconX className="h-4 w-4" />} onClick={() => setDenying(order)}>Negar</Button>}
                                        {podeEntregar && order.status === OrderStatus.Authorized && !order.receipt?.confirmedAt && (
                                            <Button variant="success" icon={<IconCheck className="h-4 w-4" />} onClick={() => setDelivering(order)}>Entregar</Button>
                                        )}
                                        {podeDevolver && order.status === OrderStatus.Authorized && returnStatus(order) !== 'total' && (
                                            <Button variant="outline" icon={<IconRefresh className="h-4 w-4" />} onClick={() => setReturning(order)}>Devolução</Button>
                                        )}
                                        {order.status === OrderStatus.Authorized && !order.stockReleasedAt && linkWhatsappPedido(order) && (
                                            <a href={linkWhatsappPedido(order)} target="_blank" rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                                                title="Abre o WhatsApp com a mensagem pronta para quem pediu">
                                                Avisar pelo WhatsApp
                                            </a>
                                        )}
                                        {!pending && onRepeat && setActiveView && hasPermission(user as any, PERMISSIONS.ORDER_CREATE as any) && (
                                            <Button variant="outline" icon={<IconRefresh className="h-4 w-4" />} onClick={() => {
                                                const { itens, avisos } = repetirPedido(order.items as any, products);
                                                if (!itens.length) { toast.error('Nenhum item deste pedido está disponível agora.'); return; }
                                                onRepeat(itens, order.sectorId?.id || '');
                                                setActiveView('new-order');
                                                if (avisos.length) {
                                                    toast(avisos.map((a) => a.motivo === 'ajustado'
                                                        ? `${a.nome}: ${a.incluido} de ${a.pedido} ${a.unidade} (disponível)`
                                                        : `${a.nome}: ${a.motivo === 'sem_estoque' ? 'sem estoque' : 'não está mais no catálogo'}`).join('\n'), { duration: 8000, icon: '⚠️' });
                                                } else toast.success('Itens do pedido anterior no carrinho. Confira e envie.');
                                            }}>Repetir pedido</Button>
                                        )}
                                        {podeCancelar(order, user) && (
                                            <Button variant="ghost" className="text-rose-700" onClick={() => { setCancelling(order); setCancelReason(''); }}>Cancelar pedido</Button>
                                        )}
                                        {!pending && <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => setViewing(order)}>Comprovante</Button>}
                                        {!isAdmin && pending && <Button variant="ghost" icon={<IconClipboard className="h-4 w-4" />} onClick={() => setViewing(order)}>Ver</Button>}
                                    </div>
                                </div>
                                <div className="border-t border-gray-100 bg-gray-50/60 px-4 sm:px-5 py-3">
                                    <ul className="flex flex-wrap gap-2">
                                        {order.items.map((i, idx) => (
                                            <li key={idx} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-sm">
                                                <span className="max-w-[220px] truncate text-gray-800" title={i.productId?.name}>{i.productId?.name || 'Produto removido'}</span>
                                                <span className="font-bold text-gray-900">{describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                {(order.returns || []).length > 0 && (
                                    <div className="border-t border-gray-100 px-4 sm:px-5 py-3 space-y-1.5">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Devoluções ao almoxarifado</p>
                                        {(order.returns || []).map((r) => (
                                            <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                                                <span className="text-xs text-gray-600">{dateTimeBR(r.returnedAt)}</span>
                                                {r.items.map((i, k) => (
                                                    <span key={k} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                                                        ↩ {describeItem(i.productId, i.quantity, (i.unitType || 'pack') as UnitType)} <span className="text-emerald-700/80">{(i.productId as any)?.name}</span>
                                                    </span>
                                                ))}
                                                {r.reason && <span className="text-xs italic text-gray-500">“{r.reason}”</span>}
                                                {r.registeredBy?.name && <span className="text-xs text-gray-500">por {r.registeredBy.name}</span>}
                                                {podeDevolver && <button onClick={() => setUndoing({ order, returnId: r.id })} className="ml-auto rounded px-2 py-1 text-xs font-semibold text-gray-600 hover:bg-red-50 hover:text-red-600">Estornar</button>}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        );
                    })}
                    <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                    {!ordersComplete && (
                        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pb-2 text-center text-sm text-gray-600">
                            Mostrando os pedidos dos últimos {RECENT_ORDER_DAYS} dias e todos os pendentes.
                            <Button size="sm" variant="ghost" loading={loadingHistory} onClick={loadHistory}>Carregar histórico completo</Button>
                        </p>
                    )}
                </div>
            )}

            <EditItemsModal order={editing?.order || null} startAdding={!!editing?.adding} onClose={() => setEditing(null)} />
            {viewing && <ReceiptModal order={orders.find((o) => o.id === viewing.id) || viewing} onClose={() => setViewing(null)}
                onEditItems={(o) => { setViewing(null); setEditing({ order: o, adding: false }); }} />}
            {returning && <ReturnModal order={returning} onClose={() => setReturning(null)} />}
            {delivering && <DeliveryModal order={orders.find((o) => o.id === delivering.id) || delivering} onClose={() => setDelivering(null)} />}
            <Modal isOpen={!!undoing} onClose={() => setUndoing(null)} size="sm" title="Estornar devolução?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setUndoing(null)}>Voltar</Button>
                    <Button variant="danger" loading={busy} onClick={async () => {
                        if (!undoing) return;
                        setBusy(true);
                        try { await removeOrderReturn(undoing.order.id, undoing.returnId); toast.success('Devolução estornada. O estoque foi ajustado.'); setUndoing(null); } finally { setBusy(false); }
                    }}>Estornar</Button></div>}>
                <p className="text-sm text-gray-600">Use apenas se a devolução foi lançada por engano. As quantidades serão <b>retiradas novamente do estoque</b>.</p>
            </Modal>
            <Modal isOpen={!!cancelling} onClose={() => setCancelling(null)} size="sm" title="Cancelar pedido?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCancelling(null)}>Voltar</Button>
                    <Button variant="danger" loading={busy} disabled={cancelReason.trim().length < 3} onClick={async () => {
                        if (!cancelling) return;
                        setBusy(true);
                        try { await cancelOrder(cancelling.id, cancelReason.trim()); toast.success('Pedido cancelado.'); setCancelling(null); } catch { /* mensagem já exibida */ } finally { setBusy(false); }
                    }}>Cancelar pedido</Button></div>}>
                <p className="text-sm text-gray-600">O pedido <b>{orderNo(cancelling)}</b> continua no histórico como cancelado.{cancelling?.status === OrderStatus.Authorized ? ' O material reservado volta a ficar disponível.' : ''}</p>
                <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="cancel-reason">Motivo</label>
                <input id="cancel-reason" className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" maxLength={300} placeholder="Ex.: pedido em duplicidade" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </Modal>
            <Modal isOpen={!!denying} onClose={() => { setDenying(null); setDenyReason(''); }} size="sm" title="Negar pedido?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => { setDenying(null); setDenyReason(''); }}>Voltar</Button><Button variant="danger" loading={busy} onClick={deny}>Negar pedido</Button></div>}>
                <p className="text-sm text-gray-600">O pedido <b>{orderNo(denying)}</b> de <b>{denying?.sectorId?.name}</b> será marcado como negado. Nenhum estoque será alterado.</p>
                <label className="mt-3 block text-sm font-medium text-gray-700" htmlFor="deny-reason">Motivo (aparece para quem pediu)</label>
                <input id="deny-reason" className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" maxLength={300} placeholder="Ex.: item em falta — peça ao fornecedor X" value={denyReason} onChange={(e) => setDenyReason(e.target.value)} />
            </Modal>
        </div>
    );
};

export default Orders;
