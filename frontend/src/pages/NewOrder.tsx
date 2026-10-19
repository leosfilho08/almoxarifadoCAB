import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import type { OrderItem, UnitType } from '../types';
import { OrderStatus } from '../types';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Input';
import { EmptyState, PageHeader } from '../components/ui/Common';
import { IconCart, IconCheck } from '../components/ui/Icons';
import { ProductPicker, CartLine } from '../components/orders/ProductPicker';
import { dateTimeBR, plural } from '../lib/format';
import { orderNo } from '../lib/orders';
import { useNavigation } from '../components/navigation';
import { cn } from '../components/ui/cn';

interface NewOrderProps {
    setActiveView: (view: string) => void;
    cart: OrderItem[];
    setCart: React.Dispatch<React.SetStateAction<OrderItem[]>>;
    selectedSector: string;
    setSelectedSector: React.Dispatch<React.SetStateAction<string>>;
}

const LAST_SECTOR = 'gap-last-sector';
const k = (i: { productId: string; unitType?: UnitType }) => `${i.productId}|${i.unitType || 'pack'}`;

const NewOrder: React.FC<NewOrderProps> = ({ setActiveView, cart, setCart, selectedSector, setSelectedSector }) => {
    const { user } = useAuth();
    const { products, sectors, categories, orders, addOrder, addOrderItems } = useData();
    const [comments, setComments] = useState('');
    const [target, setTarget] = useState<'new' | string>('new');
    const [submitting, setSubmitting] = useState(false);
    const [mobileCart, setMobileCart] = useState(false);
    const { hasBottomNav } = useNavigation();

    // Lembra o último setor usado pelo operador
    useEffect(() => {
        if (!selectedSector) {
            const last = localStorage.getItem(LAST_SECTOR);
            if (last && sectors.some((s) => s.id === last)) setSelectedSector(last);
        }
    }, [sectors, selectedSector, setSelectedSector]);

    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const myPending = useMemo(() => orders.filter((o) => o.status === OrderStatus.Pending && o.createdBy?.id === user?.id), [orders, user]);
    const items = cart.map((i) => ({ ...i, unitType: (i.unitType || 'pack') as UnitType }));

    const addItem = (productId: string, unitType: UnitType, quantity: number) => {
        setCart((prev) => {
            const exists = prev.find((i) => k(i) === `${productId}|${unitType}`);
            if (exists) return prev.map((i) => (k(i) === `${productId}|${unitType}` ? { ...i, quantity: i.quantity + quantity } : i));
            return [...prev, { productId, quantity, unitType }];
        });
        const p = productById.get(productId);
        toast.success(`${p?.name || 'Produto'} adicionado`, { id: `add-${productId}`, duration: 1500 });
    };
    const setQty = (key: string, q: number) => setCart((prev) => (q <= 0 ? prev.filter((i) => k(i) !== key) : prev.map((i) => (k(i) === key ? { ...i, quantity: q } : i))));

    const targetOrder = myPending.find((o) => o.id === target);
    const canSubmit = items.length > 0 && (target !== 'new' || !!selectedSector);

    const submit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        try {
            if (target === 'new') {
                await addOrder({ sectorId: selectedSector, items, comments: comments.trim() });
                localStorage.setItem(LAST_SECTOR, selectedSector);
                toast.success('Pedido enviado! Aguarde a autorização do almoxarifado.');
            } else {
                await addOrderItems(target, items);
                toast.success(`Itens adicionados ao pedido ${orderNo(targetOrder)}.`);
            }
            setCart([]);
            setComments('');
            setTarget('new');
            setActiveView('orders');
        } catch {
            /* o toast de erro já é exibido pela camada de dados */
        } finally {
            setSubmitting(false);
        }
    };

    const totalUnits = items.reduce((s, i) => s + i.quantity, 0);

    const summary = (
        <Card className="lg:sticky lg:top-24">
            <CardHeader title={<span className="flex items-center gap-2"><IconCart className="h-5 w-5 text-primary-600" /> Seu pedido</span>}
                actions={<span className="chip bg-primary-100 text-primary-700">{plural(items.length, 'item', 'itens')}</span>} />
            <div className="p-5 space-y-4">
                {myPending.length > 0 && (
                    <Select label="Enviar como" value={target} onChange={(e) => setTarget(e.target.value)}>
                        <option value="new">Novo pedido</option>
                        {myPending.map((o) => <option key={o.id} value={o.id}>Adicionar ao pedido pendente {orderNo(o)} ({o.sectorId?.name})</option>)}
                    </Select>
                )}
                {target === 'new' ? (
                    <Select label="Setor de destino" value={selectedSector} onChange={(e) => setSelectedSector(e.target.value)}>
                        <option value="" disabled>Selecione o setor...</option>
                        {sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                ) : targetOrder && (
                    <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
                        Os itens serão somados ao pedido <b>{orderNo(targetOrder)}</b> de {dateTimeBR(targetOrder.createdAt)} (setor {targetOrder.sectorId?.name}). Se o produto já estiver no pedido, a quantidade é somada.
                    </p>
                )}

                <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                    {items.length ? items.map((i) => (
                        <CartLine key={k(i)} product={productById.get(i.productId)} item={i} onChange={(q) => setQty(k(i), q)} onRemove={() => setQty(k(i), 0)} disabled={submitting} />
                    )) : <EmptyState title="Carrinho vazio" description="Busque produtos ao lado e clique em Adicionar." className="py-6" />}
                </div>

                {target === 'new' && <Textarea label="Observações (opcional)" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Ex.: retirar na sexta pela manhã" maxLength={1000} />}

                <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3 text-sm">
                    <span className="text-gray-600">Quantidade total</span><span className="text-lg font-black text-gray-900">{totalUnits}</span>
                </div>
                <Button size="lg" className="w-full" loading={submitting} disabled={!canSubmit} icon={<IconCheck />} onClick={submit}>
                    {target === 'new' ? 'Enviar pedido' : 'Adicionar ao pedido'}
                </Button>
                {/* Diz por que o botão está desabilitado, em vez de só deixá-lo apagado */}
                {!canSubmit && <p className="text-center text-xs font-semibold text-amber-700" role="status">
                    {!items.length ? 'Adicione pelo menos um produto para enviar.' : 'Selecione o setor de destino para enviar.'}
                </p>}
                {items.length > 0 && <button onClick={() => setCart([])} className="w-full py-1 text-center text-xs font-semibold text-gray-600 hover:text-red-600">Esvaziar carrinho</button>}
            </div>
        </Card>
    );

    return (
        <div className={cn('lg:pb-0', hasBottomNav ? 'pb-24' : 'pb-20')}>
            <PageHeader title="Novo pedido" subtitle="Escolha os produtos, a quantidade e envie para autorização." icon={<IconCart />} />
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <Card className="lg:col-span-3 p-4 sm:p-5">
                    <ProductPicker products={products} categories={categories} selected={items} onAdd={addItem} />
                </Card>
                <div className="hidden lg:block lg:col-span-2">{summary}</div>
            </div>

            {/* Barra fixa no celular */}
            {/* Fica acima da barra de navegação inferior do solicitante */}
            <div className={cn('lg:hidden fixed inset-x-0 z-40 border-t border-gray-200 bg-white p-3 shadow-2xl', hasBottomNav ? 'bottom-14' : 'bottom-0')}>
                <Button size="lg" className="w-full" icon={<IconCart />} onClick={() => setMobileCart(true)}>Ver pedido ({plural(items.length, 'item', 'itens')})</Button>
            </div>
            {mobileCart && (
                <div className="lg:hidden fixed inset-0 z-[55] flex items-end bg-black/50" onClick={(e) => e.target === e.currentTarget && setMobileCart(false)}>
                    <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-app p-2 animate-slide-up" role="dialog" aria-modal="true" aria-label="Seu pedido">
                        <div className="flex justify-end p-1"><Button size="sm" variant="ghost" onClick={() => setMobileCart(false)}>Fechar</Button></div>
                        {summary}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NewOrder;
