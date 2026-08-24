import React, { useState, useMemo, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, OrderStatus, Order, OrderItem } from '../types';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Pagination } from '../components/ui/Pagination';

const getSectorNameById = (id: string, sectors: Array<{ id: string; name: string }>) =>
    sectors.find(s => s.id === id)?.name || 'Desconhecido';

const OrderDetails: React.FC<{ order: Order, onSave: (items: OrderItem[]) => Promise<void>, onCancel: () => void }> = ({ order, onSave, onCancel }) => {
    const { products } = useData();
    // FIX: Safely access productId.id in case the product was deleted in legacy data
    const [editableItems, setEditableItems] = useState<OrderItem[]>(order.items.map(item => ({ productId: item.productId?.id || '', quantity: item.quantity })));
    const [isSaving, setIsSaving] = useState(false);
    
    const getProductName = (productId: string) => products.find(p => p.id === productId)?.name || 'Produto não encontrado';
    
    const handleQuantityChange = (productId: string, newQuantity: number) => {
        setEditableItems(items => items.map(item => item.productId === productId ? { ...item, quantity: Math.max(0, newQuantity) } : item));
    };

    const handleSaveClick = async () => {
        setIsSaving(true);
        await onSave(editableItems.filter(item => item.quantity > 0));
        setIsSaving(false);
    };

    return (
        <div className="space-y-4 text-apple-text">
            <ul className="space-y-2">
                {editableItems.map(item => (
                    <li key={item.productId} className="flex items-center justify-between">
                        <span className="text-apple-text font-medium text-[14px]">{getProductName(item.productId)}</span>
                        <Input 
                            type="number" 
                            className="w-20 text-center text-gray-900"
                            value={item.quantity}
                            step="any"
                            onChange={(e) => handleQuantityChange(item.productId, parseFloat(e.target.value) || 0)}
                            disabled={isSaving}
                        />
                    </li>
                ))}
            </ul>
             <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" onClick={handleSaveClick} disabled={isSaving}>
                    {isSaving ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
            </div>
        </div>
    );
};

const PrintAuthorizationModal: React.FC<{
    order: Order | null;
    onClose: () => void;
    onConfirm: (orderId: string, effectiveDate?: string) => void;
}> = ({ order, onClose, onConfirm }) => {
    const { products, sectors } = useData();
    const { user } = useAuth();
    const [isConfirming, setIsConfirming] = useState(false);
    const todayStr = new Date().toISOString().split('T')[0];
    const [effectiveDate, setEffectiveDate] = useState(todayStr);

    if (!order) {
        return null;
    }

    const isPrintOnly = order.status !== OrderStatus.Pending || user?.role !== Role.Admin;
    const modalTitle = isPrintOnly
        ? `Comprovante do Pedido #${order.id.slice(-6)}`
        : `Autorizar e Imprimir Pedido #${order.id.slice(-6)}`;

    const getProduct = (id: string) => products.find(p => p.id === id);

    const handlePrint = () => {
        const printContent = document.getElementById('printable-area');
        if (!printContent) return;

        const tailwindScript = `<script src="https://cdn.tailwindcss.com"></script>`;
        
        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(`
                <html>
                    <head>
                        <title>Comprovante de Retirada - Pedido #${order.id.slice(-6)}</title>
                        ${tailwindScript}
                         <style>
                            @media print {
                                body {
                                    -webkit-print-color-adjust: exact;
                                    print-color-adjust: exact;
                                    font-size: 10pt;
                                }
                                table {
                                    width: 100%;
                                }
                                thead {
                                    display: table-header-group;
                                }
                                tr {
                                    page-break-inside: avoid;
                                }
                                .signature-area {
                                    page-break-inside: avoid !important;
                                    margin-top: 5rem;
                                }
                            }
                        </style>
                    </head>
                    <body class="p-8">
                        ${printContent.innerHTML}
                    </body>
                </html>
            `);
            printWindow.document.close();
            setTimeout(() => {
                printWindow.focus();
                printWindow.print();
            }, 250);
        } else {
             alert('Não foi possível abrir a janela de impressão. Verifique se o seu navegador está bloqueando pop-ups.');
        }
    };

    const handleConfirm = async () => {
        setIsConfirming(true);
        try {
            await onConfirm(order.id, effectiveDate);
        } finally {
            setIsConfirming(false);
        }
    };

    const modalFooter = (
        <div className="flex justify-end space-x-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isConfirming}>
                {isPrintOnly ? 'Fechar' : 'Cancelar'}
            </Button>
            <Button type="button" variant={isPrintOnly ? 'primary' : 'secondary'} onClick={handlePrint} disabled={isConfirming}>
                Imprimir
            </Button>
            {!isPrintOnly && user?.role === Role.Admin && order?.status === OrderStatus.Pending && (
                <Button type="button" variant="success" onClick={handleConfirm} disabled={isConfirming}>
                    {isConfirming ? 'Confirmando...' : 'Confirmar Autorização'}
                </Button>
            )}
        </div>
    );

    return (
        <Modal isOpen={!!order} onClose={onClose} title={modalTitle} footer={modalFooter}>
            {!isPrintOnly && (
                <div className="mb-5 p-4 bg-apple-blue/5 border border-apple-blue/10 rounded-xl">
                    <Input
                        label="Data de referência do gasto"
                        type="date"
                        value={effectiveDate}
                        max={todayStr}
                        onChange={(e) => setEffectiveDate(e.target.value)}
                    />
                    <p className="text-[12px] text-apple-secondary mt-1.5">
                        Use a data em que o material foi efetivamente retirado do estoque, mesmo que diferente de hoje
                        (ex: item pego presencialmente numa semana e autorizado no sistema só depois). Essa data é o
                        que conta para os relatórios e para o gráfico de gastos semanais do dashboard.
                    </p>
                </div>
            )}
            <div id="printable-area" className="font-sans text-gray-800">
                <header className="text-center mb-8">
                    <h1 className="text-2xl font-bold">Comprovante de Retirada de Material</h1>
                    <p className="text-sm">GAP - Gestão de Almoxarifado e Patrimônio CAB</p>
                </header>
                <div className="grid grid-cols-2 gap-4 mb-6 border-b pb-4 text-sm">
                    <div><strong>Pedido Nº:</strong> #{order.id.slice(-6)}</div>
                    <div><strong>Data/Hora da Impressão:</strong> {new Date().toLocaleString('pt-BR')}</div>
                    {/* FIX: Access the id property from the populated sectorId object safely. */}
                    <div><strong>Setor Solicitante:</strong> {getSectorNameById(order.sectorId?.id || '', sectors)}</div>
                    {order.comments && (
                        <div className="col-span-2 mt-2 p-2 bg-gray-50 border border-gray-200 rounded">
                            <strong>Observações:</strong> {order.comments}
                        </div>
                    )}
                </div>
                <h2 className="text-lg font-semibold mb-4">Itens Retirados</h2>
                <table className="w-full text-left border-collapse text-sm mb-6">
                    <thead>
                        <tr className="border-b-2 border-gray-400">
                            <th className="p-2 text-gray-900">Produto</th>
                            <th className="p-2 text-right text-gray-900">Qtd.</th>
                            <th className="p-2 text-center text-gray-900">Unidade</th>
                            <th className="p-2 text-right text-gray-900">Preço Unit.</th>
                            <th className="p-2 text-right text-gray-900">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {order.items.map(item => {
                            const product = getProduct(item.productId?.id || '');
                            const price = product?.price || 0;
                            const total = price * item.quantity;
                            return (
                                <tr key={item.productId?.id || Math.random().toString()} className="border-b align-top text-gray-800">
                                    <td className="p-2">
                                        <div className="font-medium">{product?.name || 'Produto não encontrado'}</div>
                                        <div className="text-xs text-gray-600">{product?.description}</div>
                                    </td>
                                    <td className="p-2 text-right">{item.quantity}</td>
                                    <td className="p-2 text-center">{product?.unit || 'unid.'}</td>
                                    <td className="p-2 text-right">{price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                                    <td className="p-2 text-right font-medium">{total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-2 border-gray-400 font-bold">
                            <td colSpan={4} className="p-2 text-right">Valor Total Estimado:</td>
                            <td className="p-2 text-right">
                                {order.items.reduce((acc, item) => {
                                    const p = getProduct(item.productId?.id || '');
                                    return acc + ((p?.price || 0) * item.quantity);
                                }, 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </td>
                        </tr>
                    </tfoot>
                </table>
                <footer className="mt-20 text-xs signature-area space-y-16">
                    <div className="grid grid-cols-2 gap-12">
                        <div className="text-center">
                            <p className="border-t border-gray-400 pt-2">Assinatura do Solicitante</p>
                            <p className="mt-1 text-gray-600">(Recebido por)</p>
                        </div>
                        <div className="text-center">
                            <p className="border-t border-gray-400 pt-2">Assinatura do Almoxarife</p>
                            <p className="mt-1 text-gray-600">(Entregue por: Almoxarife)</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 mx-auto w-1/2">
                         <div className="text-center">
                            <p className="border-t border-gray-400 pt-2 font-semibold">Gerente Administrativa e Financeira</p>
                            <p className="mt-1 text-gray-600">(Autorizado por)</p>
                        </div>
                    </div>
                </footer>
            </div>
        </Modal>
    );
};

const EditEffectiveDateModal: React.FC<{
    order: Order;
    onClose: () => void;
    onSave: (orderId: string, effectiveDate: string) => Promise<void>;
}> = ({ order, onClose, onSave }) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const [effectiveDate, setEffectiveDate] = useState(
        order.effectiveDate ? new Date(order.effectiveDate).toISOString().split('T')[0] : todayStr
    );
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async () => {
        setIsSaving(true);
        try {
            await onSave(order.id, effectiveDate);
            onClose();
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} title={`Ajustar Data de Saída — Pedido #${order.id.slice(-6)}`}>
            <div className="space-y-4">
                <p className="text-[13px] text-apple-secondary">
                    Corrige a data usada nos relatórios e no dashboard de gastos semanais para este pedido já autorizado,
                    sem alterar itens ou estoque. Use quando o material foi retirado numa data diferente da que foi
                    registrada na autorização.
                </p>
                <Input
                    label="Data de saída (referência do gasto)"
                    type="date"
                    value={effectiveDate}
                    max={todayStr}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    disabled={isSaving}
                />
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>Cancelar</Button>
                    <Button type="button" onClick={handleSubmit} disabled={isSaving || !effectiveDate}>
                        {isSaving ? 'Salvando...' : 'Salvar'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

const Orders: React.FC = () => {
    const { user } = useAuth();
    // FIX: Destructure the newly available `updateOrderItems` function from `useData`.
    const { orders, products, sectors, updateOrderStatus, updateOrderEffectiveDate, updateOrderItems } = useData();
    const [editingOrder, setEditingOrder] = useState<Order | null>(null);
    const [editingEffectiveDateOrder, setEditingEffectiveDateOrder] = useState<Order | null>(null);
    const [viewingOrderReceipt, setViewingOrderReceipt] = useState<Order | null>(null);
    const [processingId, setProcessingId] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
    const ORDERS_PER_PAGE = 10;

    const getSectorName = (sectorId: string) => {
        const name = getSectorNameById(sectorId, sectors);
        return name === 'Desconhecido' ? 'Setor não encontrado' : name;
    };
    const getProduct = (productId: string) => products.find(p => p.id === productId);

    const userOrders = useMemo(() => {
        // FIX: Compare the ID of the populated `createdBy` user object with the current user's ID safely.
        const base = user?.role === Role.Admin ? orders : orders.filter(o => o.createdBy?.id === user?.id);

        const term = searchTerm.trim().toLowerCase();
        const start = startDate ? new Date(startDate) : null;
        const end = endDate ? new Date(`${endDate}T23:59:59`) : null;

        const filtered = base.filter(o => {
            const sectorName = getSectorNameById(o.sectorId?.id || '', sectors);
            const matchesSearch = !term
                || o.id.toLowerCase().includes(term)
                || sectorName.toLowerCase().includes(term)
                || (o.createdBy?.name || '').toLowerCase().includes(term)
                || (o.comments || '').toLowerCase().includes(term);

            const orderDate = new Date(o.createdAt);
            const matchesStart = !start || orderDate >= start;
            const matchesEnd = !end || orderDate <= end;
            const matchesStatus = statusFilter === 'all' || o.status === statusFilter;

            return matchesSearch && matchesStart && matchesEnd && matchesStatus;
        });

        return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }, [orders, user, sectors, searchTerm, startDate, endDate, statusFilter]);

    const hasActiveFilters = !!(searchTerm || startDate || endDate || statusFilter !== 'all');
    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
        setStatusFilter('all');
    };

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, startDate, endDate, statusFilter]);

    const totalPages = Math.ceil(userOrders.length / ORDERS_PER_PAGE);
    const paginatedOrders = userOrders.slice(
        (currentPage - 1) * ORDERS_PER_PAGE,
        currentPage * ORDERS_PER_PAGE
    );

    if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(1);
    }

    const handleSaveOrderItems = async (items: OrderItem[]) => {
        if(editingOrder) {
            await updateOrderItems(editingOrder.id, items);
            setEditingOrder(null);
        }
    }

    const handleUpdateStatus = async (orderId: string, status: OrderStatus) => {
        setProcessingId(orderId);
        await updateOrderStatus(orderId, status);
        setProcessingId(null);
    }

    const handleConfirmAuthorization = async (orderId: string, effectiveDate?: string) => {
        setProcessingId(orderId);
        await updateOrderStatus(orderId, OrderStatus.Authorized, effectiveDate);
        setViewingOrderReceipt(null);
        setProcessingId(null);
    };

    const handleSaveEffectiveDate = async (orderId: string, effectiveDate: string) => {
        await updateOrderEffectiveDate(orderId, effectiveDate);
        toast.success('Data de saída atualizada!');
    };


    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-[28px] font-semibold text-apple-text tracking-tight">Meus Pedidos</h1>
                    <p className="text-[15px] text-apple-secondary mt-1">Acompanhe todas as suas solicitações.</p>
                </div>
            </div>

            <Card className="p-4">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-apple-secondary">
                        {userOrders.length} {userOrders.length === 1 ? 'pedido encontrado' : 'pedidos encontrados'}
                        {hasActiveFilters && (
                            <span className="bg-apple-blue/10 text-apple-blue text-[12px] font-bold px-2 py-0.5 rounded-full">
                                {[searchTerm, startDate, endDate, statusFilter !== 'all' ? statusFilter : ''].filter(Boolean).length} filtro(s) ativo(s)
                            </span>
                        )}
                    </div>
                    {hasActiveFilters && (
                        <button onClick={clearFilters} className="text-[12px] text-apple-red hover:text-red-700 font-semibold transition-colors">
                            Limpar filtros
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <Input
                        placeholder="Buscar por setor, solicitante ou observação..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="lg:col-span-2"
                    />
                    <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value as OrderStatus | 'all')}>
                        <option value="all">Todos os Status</option>
                        <option value={OrderStatus.Pending}>Pendente</option>
                        <option value={OrderStatus.Authorized}>Autorizado</option>
                        <option value={OrderStatus.Denied}>Negado</option>
                    </Select>
                    <Input
                        type="date"
                        placeholder="Data inicial"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                    />
                    <Input
                        type="date"
                        placeholder="Data final"
                        value={endDate}
                        onChange={e => setEndDate(e.target.value)}
                    />
                </div>
            </Card>

            {paginatedOrders.length > 0 ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-6">
                        {paginatedOrders.map(order => (
                            <Card key={order.id} className="overflow-hidden hover:shadow-md transition-shadow duration-300">
                                <div className="p-5 flex flex-col sm:flex-row justify-between sm:items-start bg-apple-bg/30 border-b border-apple-separator/30">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-3">
                                            <p className="font-semibold text-apple-text text-[17px]">Pedido #{order.id.slice(-6)}</p>
                                            <Badge variant={
                                                order.status === OrderStatus.Pending ? 'warning' :
                                                order.status === OrderStatus.Authorized ? 'success' : 'danger'
                                            }>
                                                {order.status}
                                            </Badge>
                                        </div>
                                        <p className="text-[13px] font-medium text-apple-secondary flex items-center gap-1.5">
                                            <svg className="w-4 h-4 text-apple-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                                            {getSectorName(order.sectorId?.id || '')}
                                        </p>
                                        <p className="text-[13px] text-apple-tertiary flex items-center gap-1.5">
                                            <svg className="w-4 h-4 text-apple-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                            {new Date(order.createdAt).toLocaleString('pt-BR')}
                                        </p>
                                        {order.status === OrderStatus.Authorized && order.effectiveDate &&
                                            new Date(order.effectiveDate).toDateString() !== new Date(order.createdAt).toDateString() && (
                                            <p className="text-[13px] font-medium text-apple-orange flex items-center gap-1.5">
                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                                Referente a: {new Date(order.effectiveDate).toLocaleDateString('pt-BR')}
                                            </p>
                                        )}
                                        {order.comments && (
                                            <p className="text-[13px] text-apple-secondary mt-2 bg-apple-orange/5 p-2.5 rounded-[10px] border border-apple-orange/10">
                                                <span className="font-medium">Obs:</span> {order.comments}
                                            </p>
                                        )}
                                    </div>
                                    <div className="mt-4 sm:mt-0 flex flex-wrap gap-2 justify-end">
                                        {user?.role === Role.Admin && order.status === OrderStatus.Pending && (
                                            <>
                                                <Button variant="success" className="shadow-sm" onClick={() => setViewingOrderReceipt(order)} disabled={processingId === order.id}>Autorizar</Button>
                                                <Button variant="secondary" className="shadow-sm border-gray-200" onClick={() => setEditingOrder(order)} disabled={processingId === order.id}>Editar</Button>
                                                <Button variant="danger" className="shadow-sm w-full sm:w-auto" onClick={() => handleUpdateStatus(order.id, OrderStatus.Denied)} disabled={processingId === order.id}>Negar</Button>
                                            </>
                                        )}
                                        {user?.role !== Role.Admin && order.status === OrderStatus.Pending && (
                                            <Button variant="secondary" className="shadow-sm border-gray-200 bg-white" onClick={() => setViewingOrderReceipt(order)}>
                                                <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                                                Imprimir
                                            </Button>
                                        )}
                                        {order.status === OrderStatus.Authorized && (
                                            <Button variant="secondary" className="shadow-sm border-gray-200 bg-white" onClick={() => setViewingOrderReceipt(order)}>
                                                <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                                                Imprimir
                                            </Button>
                                        )}
                                        {user?.role === Role.Admin && order.status === OrderStatus.Authorized && (
                                            <Button variant="secondary" className="shadow-sm border-gray-200 bg-white" onClick={() => setEditingEffectiveDateOrder(order)}>
                                                <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                                Ajustar Data
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                <div className="p-5">
                                    <h4 className="text-[11px] font-semibold text-apple-tertiary uppercase tracking-wider mb-3">Itens Solicitados</h4>
                                    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {order.items.map(item => {
                                            const product = getProduct(item.productId?.id || '');
                                            return (
                                                <li key={item.productId?.id || Math.random().toString()} className="flex items-center justify-between p-3 bg-apple-bg/50 rounded-xl">
                                                    <span className="font-medium text-[13px] text-apple-text truncate pr-2 flex-1" title={product?.name || 'Produto não encontrado'}>{product?.name || 'Produto não encontrado'}</span>
                                                    <span className="font-semibold text-[13px] text-apple-text bg-white px-2 py-0.5 rounded-lg shadow-sm">{item.quantity} <span className="text-[11px] text-apple-tertiary font-normal">{product?.unit || 'unid.'}</span></span>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                </div>
                            </Card>
                        ))}
                    </div>
                    <div className="flex justify-center mt-8">
                        <Pagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            onPageChange={setCurrentPage}
                            itemsPerPage={ORDERS_PER_PAGE}
                            totalItems={userOrders.length}
                        />
                    </div>
                </div>
            ) : (
                <Card className="p-10 text-center">
                    <p className="text-apple-tertiary text-[15px]">
                        {hasActiveFilters ? 'Nenhum pedido encontrado para os filtros selecionados.' : 'Nenhum pedido encontrado.'}
                    </p>
                    {hasActiveFilters && (
                        <button onClick={clearFilters} className="mt-2 text-[13px] text-apple-blue hover:text-blue-600 font-semibold transition-colors">
                            Limpar filtros
                        </button>
                    )}
                </Card>
            )}
            
            <Modal isOpen={!!editingOrder} onClose={() => setEditingOrder(null)} title={`Editar Pedido #${editingOrder?.id.slice(-6)}`}>
                {editingOrder && <OrderDetails order={editingOrder} onSave={handleSaveOrderItems} onCancel={() => setEditingOrder(null)} />}
            </Modal>
            
            {viewingOrderReceipt && (
                <PrintAuthorizationModal
                    order={viewingOrderReceipt}
                    onClose={() => setViewingOrderReceipt(null)}
                    onConfirm={handleConfirmAuthorization}
                />
            )}

            {editingEffectiveDateOrder && (
                <EditEffectiveDateModal
                    order={editingEffectiveDateOrder}
                    onClose={() => setEditingEffectiveDateOrder(null)}
                    onSave={handleSaveEffectiveDate}
                />
            )}
        </div>
    );
};

export default Orders;