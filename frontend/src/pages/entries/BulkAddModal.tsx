/** Inclusão de vários produtos de uma vez na nota. */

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
import { PaginatedEntryItemsTable } from './EntryItemsTable';
import { QuickProductForm } from './QuickProductForm';
import { ProductEntryForm } from './EntryForm';
import { DeleteEntryConfirmationModal } from './DeleteEntryModal';
import { InconsistencyReportModal } from './XmlImportReview';

export interface BulkAddModalProps {
    isOpen: boolean;
    onClose: () => void;
    availableProducts: Product[];
    onAddItems: (items: ProductEntryItem[]) => void;
    /** O que o fornecedor da nota já vendeu (preço e quantidade da última compra), por produto. */
    historicoFornecedor?: Map<string, { price: number; quantity: number; unitType: 'pack' | 'fraction' }>;
    nomeFornecedor?: string;
}

export const BulkAddModal: React.FC<BulkAddModalProps> = ({ isOpen, onClose, availableProducts, onAddItems, historicoFornecedor, nomeFornecedor }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedItems, setSelectedItems] = useState<Record<string, { quantity: number; price: number }>>({});

    useEffect(() => {
        if (!isOpen) {
            setSearchTerm('');
            setSelectedItems({});
        }
    }, [isOpen]);

    const filteredProducts = useMemo(() => {
        if (!searchTerm) return availableProducts;
        return availableProducts.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [searchTerm, availableProducts]);

    const handleToggleSelect = (product: Product) => {
        setSelectedItems(prev => {
            const newSelected = { ...prev };
            if (newSelected[product.id]) {
                delete newSelected[product.id];
            } else {
                // preço da última compra deste fornecedor, quando há; senão o custo do cadastro
                newSelected[product.id] = { quantity: 1, price: historicoFornecedor?.get(product.id)?.price ?? (product.price || 0) };
            }
            return newSelected;
        });
    };

    /** Marca de uma vez os produtos que o fornecedor já vendeu, com a quantidade e o preço da última compra. */
    const marcarDoFornecedor = () => {
        setSelectedItems(prev => {
            const novo = { ...prev };
            for (const p of availableProducts) {
                const h = historicoFornecedor?.get(p.id);
                if (h && !novo[p.id]) novo[p.id] = { quantity: Math.max(1, h.quantity), price: h.price };
            }
            return novo;
        });
    };
    const doFornecedor = availableProducts.filter(p => historicoFornecedor?.has(p.id)).length;

    const handleItemChange = (productId: string, field: 'quantity' | 'price', value: number) => {
        if (value < 0) return;
        setSelectedItems(prev => ({
            ...prev,
            [productId]: {
                ...prev[productId],
                [field]: value,
            }
        }));
    };

    const handleAddClick = () => {
        const entries = Object.entries(selectedItems) as [string, { quantity: number; price: number }][];
        const itemsToAdd: ProductEntryItem[] = entries
            .filter(([, data]) => data.quantity > 0)
            .map(([productId, data]) => {
                const product = availableProducts.find(p => p.id === productId)!;
                return {
                    productId: product,
                    quantity: data.quantity,
                    price: data.price,
                };
            });
        if (itemsToAdd.length > 0) {
            onAddItems(itemsToAdd);
        }
    };

    const footer = (
        <div className="flex justify-end space-x-2">
            <Button variant="secondary" onClick={onClose} className="!bg-slate-100 !text-slate-600 hover:!bg-slate-200 border-0 font-bold rounded-xl">Cancelar</Button>
            <Button onClick={handleAddClick} disabled={Object.keys(selectedItems).length === 0}>
                Adicionar Selecionados ({Object.keys(selectedItems).length})
            </Button>
        </div>
    );
    
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Adicionar Produtos em Massa" footer={footer}>
            <div className="space-y-4">
                <Input
                    placeholder="Buscar produto..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    icon={<SearchIcon />}
                    autoFocus
                />
                {doFornecedor > 0 && (
                    <button type="button" onClick={marcarDoFornecedor} data-testid="marcar-fornecedor"
                        className="w-full rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-left text-sm font-bold text-sky-900 hover:bg-sky-100">
                        Marcar os {doFornecedor} produto(s) que {nomeFornecedor || 'este fornecedor'} já vendeu
                        <span className="block text-xs font-normal text-sky-800">Vêm com a quantidade e o preço da última compra — é só ajustar o que mudou.</span>
                    </button>
                )}
                <div className="max-h-80 overflow-y-auto border-t border-b divide-y -mx-6 px-6">
                    {filteredProducts.length > 0 ? filteredProducts.map(product => {
                        const selectedItem = selectedItems[product.id];
                        return (
                            <div key={product.id} className={`p-3 ${selectedItem ? 'bg-blue-50' : ''}`}>
                                <div className="flex items-center justify-between">
                                    <label className="flex items-center gap-3 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={!!selectedItem}
                                            onChange={() => handleToggleSelect(product)}
                                            className="h-4 w-4 rounded border-gray-300 text-primary-700 focus:ring-primary-500"
                                        />
                                        <span className="font-medium text-gray-800">{product.name}</span>
                                    </label>
                                    <span className="text-right text-sm text-gray-500">Em estoque: {product.quantity}
                                        {historicoFornecedor?.get(product.id) && <span className="block text-[11px] font-semibold text-sky-700">já vendido por este fornecedor</span>}
                                    </span>
                                </div>
                                {selectedItem && (
                                    <div className="mt-2 pl-8 flex items-center gap-3">
                                        <Input
                                            label="Qtd."
                                            type="number"
                                            className="!py-1 w-24"
                                            min="1"
                                            value={selectedItem.quantity}
                                            onChange={e => handleItemChange(product.id, 'quantity', parseInt(e.target.value) || 0)}
                                        />
                                        <Input
                                            label="Preço Unit."
                                            type="number"
                                            className="!py-1 w-28"
                                            min="0"
                                            step="0.0001"
                                            value={selectedItem.price}
                                            onChange={e => handleItemChange(product.id, 'price', parseFloat(e.target.value) || 0)}
                                        />
                                    </div>
                                )}
                            </div>
                        );
                    }) : (
                        <p className="p-4 text-center text-gray-500">Nenhum produto encontrado.</p>
                    )}
                </div>
            </div>
        </Modal>
    );
};
