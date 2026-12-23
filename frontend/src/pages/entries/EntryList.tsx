/** Lista das entradas: tabela nas telas grandes e cartões no celular e tablet. */

import React from 'react';
import { ProductEntry, Supplier, Order, Sector } from '../../types';
import { Card } from '../../components/ui/Card';

import { TrashIcon, ChevronDownIcon, EditIcon } from './icons';
import { PaginatedEntryItemsTable } from './EntryItemsTable';

export const getSupplierName = (supplier: Supplier) => supplier?.name || 'N/A';

export const EntryList: React.FC<{
    pageItems: ProductEntry[];
    orders: Order[];
    expandedEntryId: string | null;
    onToggle: (entryId: string) => void;
    onEdit: (entry: ProductEntry) => void;
    onDelete: (entry: ProductEntry) => void;
}> = ({ pageItems, orders, expandedEntryId, onToggle, onEdit, onDelete }) => {
    const getSectorName = (sector: Sector) => sector?.name || 'N/A';

    const getAssociatedOrders = (entry: ProductEntry): Order[] => {
        const entryProductIds = new Set(
            entry.items
                .filter(item => item.productId) // Filtra itens sem produto (excluídos)
                .map(item => item.productId.id)
        );
        const entryDate = new Date(entry.issueDate).getTime();

        return orders.filter(order => {
            const orderDate = new Date(order.createdAt).getTime();
            if (orderDate < entryDate) {
                return false;
            }
            return order.items.some(item => item.productId && entryProductIds.has(item.productId.id));
        }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    };

    return (
        <>
            {/* Tabela (telas grandes) */}
            <div className="hidden lg:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="bg-primary-900/5 border-b border-gray-200">
                                    <th scope="col" className="w-12 px-4 py-3"></th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Nota Fiscal</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Fornecedor</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Data Emissão</th>
                                    <th scope="col" className="px-4 py-3 text-center text-xs font-bold text-gray-600 uppercase tracking-wider">Itens / Qtd.</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Valor Total</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {pageItems.map((entry, idx) => {
                                    const isExpanded = expandedEntryId === entry.id;
                                    const associatedOrders = isExpanded ? getAssociatedOrders(entry) : [];
                                    const displayTotal = entry.totalValue !== undefined
                                        ? entry.totalValue
                                        : entry.items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
                                    const totalQty = entry.items.reduce((acc, item) => acc + item.quantity, 0);
                                    const distinctProducts = entry.items.length;

                                    return (
                                    <React.Fragment key={entry.id}>
                                        <tr className={`transition-colors duration-150 cursor-pointer group ${
                                            isExpanded ? 'bg-primary-50' : idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-gray-50/60 hover:bg-slate-100'
                                        }`}>
                                            <td className="px-4 py-4 text-center">
                                                <button
                                                    onClick={() => onToggle(entry.id)}
                                                    className={`p-1.5 rounded-lg transition-colors ${
                                                        isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-400 hover:bg-gray-200 hover:text-gray-600'
                                                    }`}
                                                    title={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'}
                                                >
                                                    <ChevronDownIcon isOpen={isExpanded} />
                                                </button>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="text-sm font-bold text-gray-900">#{entry.invoiceNumber}</span>
                                                    {entry.compraRapida && <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white" data-testid="selo-compra-rapida">⚡ Compra rápida</span>}
                                                    {!entry.compraRapida && entry.items.some(i => i.destino === 'consumo') && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800" data-testid="selo-consumo-nota">Uso e consumo</span>}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-primary-400 flex-shrink-0"></span>
                                                    <span className="text-sm text-gray-700 font-medium">{getSupplierName(entry.supplierId)}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-sm text-gray-500">
                                                {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className="inline-flex flex-col items-center">
                                                    <span className="text-sm font-semibold text-gray-800">{totalQty.toLocaleString('pt-BR')}</span>
                                                    <span className="text-xs text-gray-400">{distinctProducts} produto{distinctProducts !== 1 ? 's' : ''}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-right">
                                                <span className={`inline-block px-3 py-1 rounded-lg text-sm font-bold ${
                                                    displayTotal >= 1000
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : displayTotal >= 100
                                                        ? 'bg-blue-50 text-primary-700'
                                                        : 'bg-gray-100 text-gray-700'
                                                }`}>
                                                    {displayTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => onEdit(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-700 transition-colors shadow-sm"
                                                    >
                                                        <EditIcon /> Editar
                                                    </button>
                                                    <button
                                                        onClick={() => onDelete(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors shadow-sm"
                                                    >
                                                        <TrashIcon className="h-4 w-4" /> Excluir
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <tr>
                                                <td colSpan={7} className="p-0 border-b border-primary-100">
                                                    <div className="bg-gray-50 p-5 border-l-4 border-primary-400">
                                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                                            {/* Itens da Nota */}
                                                            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                                                    <h4 className="font-bold text-gray-800 text-sm">Itens desta Nota Fiscal</h4>
                                                                    <span className="ml-auto text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{entry.items.length} produto(s)</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={8} />
                                                                </div>
                                                            </div>

                                                            {/* Pedidos Associados */}
                                                            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                                                    <h4 className="font-bold text-gray-800 text-sm">Pedidos Associados</h4>
                                                                    <span className="ml-auto text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{associatedOrders.length} pedido(s)</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    {associatedOrders.length > 0 ? (
                                                                        <ul className="space-y-2 max-h-56 overflow-y-auto">
                                                                            {associatedOrders.map(order => (
                                                                                <li key={order.id} className="text-sm text-gray-700 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100 flex items-center gap-2">
                                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                                                                                    <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                                                    <span className="ml-auto text-xs text-gray-400">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                                                </li>
                                                                            ))}
                                                                        </ul>
                                                                    ) : (
                                                                        <p className="text-sm text-gray-400 italic py-4 text-center">Nenhum pedido associado encontrado.</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                )})}
                                {pageItems.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-4 text-center text-sm text-gray-500">
                                            Nenhuma entrada encontrada para os filtros selecionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
            
            {/* Cartões (celular: 1 coluna · tablet: 2 colunas) */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
                {pageItems.length > 0 ? pageItems.map(entry => {
                    const isExpanded = expandedEntryId === entry.id;
                    const associatedOrders = isExpanded ? getAssociatedOrders(entry) : [];
                    const displayTotal = entry.totalValue !== undefined
                        ? entry.totalValue
                        : entry.items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
                    const totalQty = entry.items.reduce((acc, item) => acc + item.quantity, 0);

                    return (
                        <Card key={entry.id} className={`overflow-hidden ${isExpanded ? 'md:col-span-2' : ''}`}>
                            {/* Card Header */}
                            <div className="p-4">
                                <div className="flex justify-between items-start gap-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-base text-gray-900">{entry.compraRapida ? '' : 'NF '}#{entry.invoiceNumber}</span>
                                            {entry.compraRapida && <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500 text-white" data-testid="selo-compra-rapida">⚡ Compra rápida</span>}
                                            {!entry.compraRapida && entry.items.some(i => i.destino === 'consumo') && <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800" data-testid="selo-consumo-nota">Uso e consumo</span>}
                                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                                displayTotal >= 1000 ? 'bg-emerald-100 text-emerald-700' :
                                                displayTotal >= 100 ? 'bg-blue-100 text-primary-700' : 'bg-gray-100 text-gray-600'
                                            }`}>
                                                {displayTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </span>
                                        </div>
                                        <p className="text-sm text-gray-600 mt-1 flex items-start gap-1.5 break-words">
                                            <span className="mt-1.5 w-1.5 h-1.5 shrink-0 rounded-full bg-primary-400 inline-block"></span>
                                            <span className="min-w-0">{getSupplierName(entry.supplierId)}</span>
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => onToggle(entry.id)}
                                        className={`p-1.5 rounded-lg flex-shrink-0 transition-colors ${
                                            isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-400 bg-gray-100 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ChevronDownIcon isOpen={isExpanded} />
                                    </button>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                    <span>📅 {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span>📦 {totalQty} unid. / {entry.items.length} produto(s)</span>
                                </div>
                                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2">
                                    <button
                                        onClick={() => onEdit(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-700 transition-colors"
                                    >
                                        <EditIcon /> Editar
                                    </button>
                                    <button
                                        onClick={() => onDelete(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                                    >
                                        <TrashIcon className="h-4 w-4" /> Excluir
                                    </button>
                                </div>
                            </div>
                            {isExpanded && (
                                <div className="bg-gray-50 border-t border-gray-100 p-4 border-l-4 border-l-primary-400 flex flex-col gap-3">
                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Itens da Nota</h4>
                                            <span className="ml-auto text-xs text-gray-400">{entry.items.length} produto(s)</span>
                                        </div>
                                        <div className="p-2">
                                            <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={5} />
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Pedidos Associados</h4>
                                            <span className="ml-auto text-xs text-gray-400">{associatedOrders.length}</span>
                                        </div>
                                        <div className="p-2">
                                            {associatedOrders.length > 0 ? (
                                                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                                                    {associatedOrders.map(order => (
                                                        <li key={order.id} className="text-xs text-gray-700 px-2 py-1.5 bg-amber-50 rounded-lg border border-amber-100 flex justify-between">
                                                            <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                            <span className="text-gray-400">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-xs text-gray-400 italic py-3 text-center">Nenhum pedido associado.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>
                    );
                }) : (
                    <Card className="p-6 text-center text-gray-400 md:col-span-2">
                        <p className="font-medium">Nenhuma entrada encontrada para os filtros selecionados.</p>
                    </Card>
                )}
            </div>
        </>
    );
};
