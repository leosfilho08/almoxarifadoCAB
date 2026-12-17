/** Tabela paginada dos itens da nota (com edição e exclusão). */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { ProductEntry, ProductEntryItem, Supplier, Product, Category, Order, User, Sector } from '../../types';
import { parseProductEntryXML } from '../../lib/api';
import { SupplierPicker } from '../../components/SupplierPicker';
import toast from 'react-hot-toast';
import { FiscalCouponBox } from '../../components/FiscalCouponBox';
import { findProductByBarcode } from '../../lib/api';
import { Pagination, usePagination, PageBar, usePerPage } from '../../components/ui/Pagination';
import { useDebounced } from '../../components/ui/Common';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { isFractionable, perPack } from '../../lib/units';
import { SimilarProductsWarning } from '../../components/SimilarProductsWarning';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { UNITS_OF_MEASURE } from '../../constants';

import { TrashIcon, SearchIcon, FilterIcon, ChevronDownIcon, EditIcon, XMarkIcon, PackageIcon, ArrowLeftIcon, DocumentArrowUpIcon } from './icons';
import { QuickProductForm } from './QuickProductForm';
import { BulkAddModal } from './BulkAddModal';
import { ProductEntryForm } from './EntryForm';
import { DeleteEntryConfirmationModal } from './DeleteEntryModal';
import { InconsistencyReportModal } from './XmlImportReview';
import { useStorageName } from '../../components/StorageLocationSelect';
import { DestinoSelect } from '../../components/ConsumoDiretoPanel';

export const PaginatedEntryItemsTable: React.FC<{
    items: ProductEntryItem[];
    onRemove?: (productId: string) => void;
    onEdit?: (index: number, dados: { quantity: number; price: number; storageLocationId?: string }) => void;
    /** Troca o destino do item (estoque ou uso e consumo). Sem esta função o seletor não aparece. */
    onDestino?: (index: number, destino: 'estoque' | 'consumo') => void;
    readOnly?: boolean;
    itemsPerPage?: number;
}> = ({ items, onRemove, onEdit, onDestino, readOnly = false, itemsPerPage = 5 }) => {
    const [currentPage, setCurrentPage] = useState(1);
    const [editando, setEditando] = useState<number | null>(null);
    const [rascunho, setRascunho] = useState<{ quantity: number; price: number; storageLocationId: string }>({ quantity: 0, price: 0, storageLocationId: '' });
    const { storageLocations } = useData();
    const nomeLocal = useStorageName();
    
    // Reseta para a página 1 se a lista de itens mudar drasticamente
    useEffect(() => {
        const maxPage = Math.ceil(items.length / itemsPerPage) || 1;
        if (currentPage > maxPage) setCurrentPage(1);
    }, [items.length, itemsPerPage, currentPage]);

    const totalPages = Math.ceil(items.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentItems = items.slice(startIndex, startIndex + itemsPerPage);

    const getProductName = (p: Product) => p?.name || 'Produto Removido/Desconhecido';

    if (items.length === 0) return <p className="text-sm text-center text-gray-500 py-4">Nenhum item na lista.</p>;

    return (
        <div className="flex flex-col space-y-2">
            <div className="overflow-x-auto border rounded-md shadow-sm">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Produto</th>
                            <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Qtd.</th>
                            <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Preço Unit.</th>
                            <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                            {!readOnly && onRemove && <th className="px-4 py-2 w-10"></th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {currentItems.map((item, idx) => (
                            <tr key={`${item.productId?.id || 'unknown'}-${idx}`} className={`transition-colors ${
                                idx % 2 === 0 ? 'bg-white hover:bg-blue-50/30' : 'bg-gray-50/60 hover:bg-blue-50/30'
                            }`}>
                                <td className="px-4 py-2 text-sm text-gray-900">
                                    {getProductName(item.productId)}
                                    {editando === startIndex + idx ? (
                                        <select className="field !mt-1 !w-full !py-1 text-xs" aria-label="Onde guardar" value={rascunho.storageLocationId}
                                            onChange={e => setRascunho({ ...rascunho, storageLocationId: e.target.value })}>
                                            <option value="">Sem localização</option>
                                            {storageLocations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                        </select>
                                    ) : item.destino === 'consumo' ? null : (item.storageLocationId || item.productId?.storageLocation) ? (
                                        <span className="mt-0.5 block text-[11px] font-semibold text-primary-700" data-testid="local-no-item">📍 {nomeLocal(item.storageLocationId || item.productId?.storageLocation)}</span>
                                    ) : null}
                                    {!readOnly && onDestino ? (
                                        <div><DestinoSelect value={item.destino} onChange={(d) => onDestino(startIndex + idx, d)} /></div>
                                    ) : item.destino === 'consumo' ? (
                                        <span data-testid="selo-consumo" className="mt-0.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">Uso e consumo</span>
                                    ) : null}
                                </td>
                                <td className="px-4 py-2 text-sm text-gray-500 text-right whitespace-nowrap">
                                    {editando === startIndex + idx ? (
                                        <input type="number" min="1" className="field !w-20 !py-1 text-right" value={rascunho.quantity}
                                            onChange={e => setRascunho({ ...rascunho, quantity: parseInt(e.target.value, 10) || 1 })} aria-label="Quantidade" />
                                    ) : (
                                        <>
                                            {item.quantity} <span className="text-xs font-semibold uppercase text-gray-400">
                                                {item.unitType === 'fraction' ? item.productId?.fractionUnit : item.productId?.unit}
                                            </span>
                                            {item.unitType === 'fraction' && item.productId?.unitsPerPack > 1 && (
                                                <span className="block text-[11px] text-primary-700">
                                                    = {(item.quantity / item.productId.unitsPerPack).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {item.productId.unit}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </td>
                                <td className="px-4 py-2 text-sm text-gray-500 text-right">
                                    {editando === startIndex + idx ? (
                                        <input type="number" min="0" step="0.0001" className="field !w-24 !py-1 text-right" value={rascunho.price}
                                            onChange={e => setRascunho({ ...rascunho, price: parseFloat(e.target.value) || 0 })} aria-label="Preço" />
                                    ) : item.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                </td>
                                <td className="px-4 py-2 text-sm font-semibold text-gray-700 text-right">
                                    {(Math.round(((item.unitType === 'fraction' && item.productId?.unitsPerPack > 1 ? item.quantity / item.productId.unitsPerPack : item.quantity)) * item.price * 100) / 100)
                                        .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                {!readOnly && onRemove && item.productId && (
                                    <td className="px-4 py-2 text-center">
                                        {onEdit && (editando === startIndex + idx ? (
                                            <>
                                                <button type="button" onClick={() => { onEdit(startIndex + idx, { quantity: rascunho.quantity, price: rascunho.price, ...(rascunho.storageLocationId ? { storageLocationId: rascunho.storageLocationId } : {}) }); setEditando(null); }}
                                                    className="mr-2 text-emerald-600 hover:text-emerald-800 font-bold text-xs">Salvar</button>
                                                <button type="button" onClick={() => setEditando(null)} className="mr-2 text-gray-400 hover:text-gray-600 text-xs">Cancelar</button>
                                            </>
                                        ) : (
                                            <button type="button" aria-label={`Editar ${getProductName(item.productId)}`}
                                                onClick={() => { setEditando(startIndex + idx); setRascunho({ quantity: item.quantity, price: item.price, storageLocationId: item.storageLocationId || item.productId?.storageLocation || '' }); }}
                                                className="mr-2 text-primary-600 hover:text-primary-800 text-xs font-bold">Editar</button>
                                        ))}
                                        <button type="button" onClick={() => onRemove(item.productId.id)} className="text-red-500 hover:text-red-700 transition-colors">
                                            <TrashIcon className="h-4 w-4" />
                                        </button>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            
            {totalPages > 1 && (
                <div className="flex justify-between items-center text-sm px-1 pt-1">
                    <span className="text-gray-600">
                        Mostrando {startIndex + 1}-{Math.min(startIndex + itemsPerPage, items.length)} de {items.length} itens
                    </span>
                    <div className="space-x-1">
                        <Button 
                            type="button" 
                            variant="secondary" 
                            className="!px-2 !py-1 text-xs" 
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                        >
                            Anterior
                        </Button>
                        <span className="px-2 text-gray-600 font-medium">{currentPage} / {totalPages}</span>
                        <Button 
                            type="button" 
                            variant="secondary" 
                            className="!px-2 !py-1 text-xs" 
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                        >
                            Próxima
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};
