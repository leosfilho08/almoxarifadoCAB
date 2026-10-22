/** Conferência da importação de XML: vínculo de produtos, unidade sugerida e duplicados. */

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
import { BulkAddModal } from './BulkAddModal';
import { ProductEntryForm } from './EntryForm';
import { DeleteEntryConfirmationModal } from './DeleteEntryModal';

export interface InconsistencyReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    importData: any;
    categories: Category[];
    allProducts: Product[];
    onFinalize: (finalData: any) => Promise<void>;
    /** Importação em lote: "2 de 5" no título */
    progresso?: string;
}

export const InconsistencyReportModal: React.FC<InconsistencyReportModalProps> = ({ isOpen, onClose, importData, categories, allProducts, onFinalize, progresso }) => {
    const [localItems, setLocalItems] = useState<any[]>([]);
    const [supplierData, setSupplierData] = useState<any>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (importData) {
            setLocalItems(importData.items.map((item: any) => ({
                ...item,
                // Garantir que temos os campos necessários para correção
                selectedProductId: item.matchedProductId || '',
                newProductCategory: item.suggestedCategory?.id || '',
                // Unidade e fração sugeridas pela nota (ex.: KG → Quilo + Grama/1000)
                newProductFractionUnit: item.xmlData?.suggestedFractionUnit || '',
                newProductUnitsPerPack: item.xmlData?.suggestedUnitsPerPack || 1,
                useFraction: !!item.xmlData?.suggestedFractionUnit,
                action: item.status === 'matched' ? 'use_existing' : 'create_new'
            })));
            setSupplierData(importData.supplier);
        }
    }, [importData]);

    const handleItemActionChange = (index: number, action: 'use_existing' | 'create_new') => {
        const newItems = [...localItems];
        newItems[index].action = action;
        if (action === 'use_existing' && !newItems[index].selectedProductId) {
            // Tenta dar um match automático se houver um produto com o mesmo nome exato
            const match = allProducts.find(p => p.name.toLowerCase() === newItems[index].xmlData.name.toLowerCase());
            if (match) newItems[index].selectedProductId = match.id;
        }
        setLocalItems(newItems);
    };

    const handleProductChange = (index: number, productId: string) => {
        const newItems = [...localItems];
        newItems[index].selectedProductId = productId;
        setLocalItems(newItems);
    };

    const handleCategoryChange = (index: number, categoryId: string) => {
        const newItems = [...localItems];
        newItems[index].newProductCategory = categoryId;
        setLocalItems(newItems);
    };

    const isReady = localItems.every(item => {
        if (item.action === 'use_existing') return !!item.selectedProductId;
        if (item.action === 'create_new') return !!item.newProductCategory;
        return false;
    });

    const handleConfirm = async () => {
        setIsSaving(true);
        try {
            const finalData = {
                invoice: importData.invoice,
                supplier: {
                    id: supplierData.matchedId,
                    // novo: dados completos; reconhecido pelo nome: só o necessário para gravar o CNPJ e o nome fantasia
                    data: supplierData.status === 'new' ? supplierData.info
                        : { cnpj: supplierData.info?.cnpj, tradeName: supplierData.info?.tradeName }
                },
                items: localItems.map(item => ({
                    productId: item.action === 'use_existing' ? item.selectedProductId : null,
                    newProduct: item.action === 'create_new' ? {
                        name: item.xmlData.name,
                        categoryId: item.newProductCategory,
                        unit: item.xmlData.unit,
                        fractionUnit: item.useFraction ? item.newProductFractionUnit : '',
                        unitsPerPack: item.useFraction ? item.newProductUnitsPerPack : 1,
                    } : null,
                    quantity: item.xmlData.quantity,
                    price: item.xmlData.price
                })),
                notes: `Importação automática da NF #${importData.invoice.number}`
            };
            await onFinalize(finalData);
        } finally {
            setIsSaving(false);
        }
    };

    if (!importData) return null;

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={onClose} 
            title={`${progresso ? `Nota ${progresso} · ` : ''}Relatório de Importação - NF #${importData.invoice.number}`}
            maxWidth="max-w-5xl"
        >
            <div className="space-y-6">
                {/* Cabeçalho de Status */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`p-4 rounded-xl border ${supplierData?.status === 'matched' ? 'bg-green-50 border-green-100' : 'bg-orange-50 border-orange-100'}`}>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Fornecedor</h4>
                        <div className="flex items-center gap-3">
                            <div className={`w-2 h-2 rounded-full ${supplierData?.status === 'matched' ? 'bg-green-500' : 'bg-orange-500'}`}></div>
                            <span className="font-bold text-gray-800">{supplierData?.info.name}</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                            {supplierData?.status === 'matched' ? (supplierData?.matchedByName ? '✓ Fornecedor reconhecido pelo nome — o CNPJ da nota será gravado no cadastro' : '✓ Fornecedor já cadastrado') : '⚠ Novo fornecedor será criado'}
                        </p>
                    </div>
                    <div className="p-4 rounded-xl border bg-blue-50 border-blue-100">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Resumo da Nota</h4>
                        <div className="flex justify-between items-center">
                            <span className="text-sm font-medium text-gray-700">Data de Emissão:</span>
                            <span className="text-sm font-bold text-gray-900">{new Date(importData.invoice.issueDate).toLocaleDateString('pt-BR')}</span>
                        </div>
                        <div className="flex justify-between items-center mt-1">
                            <span className="text-sm font-medium text-gray-700">Total de Itens:</span>
                            <span className="text-sm font-bold text-gray-900">{importData.items.length}</span>
                        </div>
                    </div>
                </div>

                {/* Lista de Itens com Inconsistências */}
                <div className="space-y-4">
                    <h3 className="font-bold text-gray-800 flex items-center gap-2">
                        <PackageIcon />
                        Conferência de Produtos
                    </h3>
                    <div className="border rounded-xl overflow-hidden divide-y">
                        {localItems.map((item, idx) => (
                            <div key={idx} className={`p-4 ${item.status === 'unmatched' ? 'bg-amber-50/30' : 'bg-white'}`}>
                                <div className="flex flex-col lg:flex-row gap-4 items-start">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono text-gray-400">#{item.xmlData.xmlCode}</span>
                                            <h5 className="font-bold text-gray-900 truncate">{item.xmlData.name}</h5>
                                        </div>
                                        <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                                            <span>Qtd: <strong>{item.xmlData.quantity}</strong></span>
                                            <span>Preço: <strong>{item.xmlData.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></span>
                                        </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                                        <div className="flex flex-col gap-1">
                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Ação</label>
                                            <div className="flex bg-gray-100 p-1 rounded-lg">
                                                <button 
                                                    onClick={() => handleItemActionChange(idx, 'use_existing')}
                                                    className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${item.action === 'use_existing' ? 'bg-white text-primary-600 shadow-sm' : 'text-gray-500'}`}
                                                >
                                                    Vincular Existente
                                                </button>
                                                <button 
                                                    onClick={() => handleItemActionChange(idx, 'create_new')}
                                                    className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${item.action === 'create_new' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500'}`}
                                                >
                                                    Novo Produto
                                                </button>
                                            </div>
                                        </div>

                                        {item.action === 'use_existing' ? (
                                            <div className="flex flex-col gap-1 flex-1 sm:w-64">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Selecionar Produto</label>
                                                <SearchSelect
                                                    value={item.selectedProductId}
                                                    onChange={(valor) => handleProductChange(idx, valor)}
                                                    options={allProducts.map(p => ({
                                                        value: p.id,
                                                        label: p.name,
                                                        description: `${p.category?.name || 'Sem categoria'} · estoque ${p.quantity} ${p.unit}`,
                                                        keywords: `${p.description || ''} ${p.barcode || ''}`,
                                                    }))}
                                                    placeholder="Selecione um produto..."
                                                    searchPlaceholder="Buscar por nome, descrição ou código de barras..."
                                                    emptyText="Nenhum produto encontrado. Use “Novo Produto”."
                                                />
                                            </div>
                                        ) : (
                                            <div className="flex flex-col gap-1 flex-1 sm:w-64">
                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Atribuir Categoria</label>
                                                <SearchSelect
                                                    value={item.newProductCategory}
                                                    onChange={(valor) => handleCategoryChange(idx, valor)}
                                                    options={categories.map(c => ({ value: c.id, label: c.name }))}
                                                    placeholder="Selecione uma categoria..."
                                                    searchPlaceholder="Buscar categoria..."
                                                    emptyText="Nenhuma categoria com esse nome."
                                                />
                                                {item.xmlData?.unit && (
                                                    <p className="mt-1 text-[11px] text-gray-500">
                                                        Unidade da nota: <b>{item.xmlData.unitFromInvoice || item.xmlData.unit}</b> → cadastrada como <b>{item.xmlData.unit}</b>
                                                    </p>
                                                )}
                                                {item.newProductFractionUnit && (
                                                    <label className="mt-1 flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-2 py-1.5 text-[11px] text-primary-900">
                                                        <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 accent-primary-600" checked={!!item.useFraction}
                                                            onChange={(e) => { const novos = [...localItems]; novos[idx].useFraction = e.target.checked; setLocalItems(novos); }} />
                                                        <span>
                                                            Permitir fração: <b>1 {item.xmlData.unit} = {item.newProductUnitsPerPack} {item.newProductFractionUnit}</b>
                                                            <span className="block text-primary-700">Permite comprar e retirar em {item.newProductFractionUnit.toLowerCase()}.</span>
                                                        </span>
                                                    </label>
                                                )}
                                                {item.xmlData?.name && (
                                                    <div className="mt-2">
                                                        <SimilarProductsWarning
                                                            name={item.xmlData.name}
                                                            products={allProducts}
                                                            onUseExisting={(p) => {
                                                                const novos = [...localItems];
                                                                novos[idx].action = 'use_existing';
                                                                novos[idx].selectedProductId = p.id;
                                                                setLocalItems(novos);
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer do Modal */}
                <div className="flex justify-end gap-3 pt-6 border-t">
                    <Button variant="secondary" onClick={onClose} disabled={isSaving}>
                        Cancelar Importação
                    </Button>
                    <Button 
                        onClick={handleConfirm} 
                        disabled={!isReady || isSaving}
                        className="bg-primary-600 text-white hover:bg-primary-700 !text-white px-8"
                    >
                        {isSaving ? 'Processando...' : 'Finalizar e Salvar Entrada'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
