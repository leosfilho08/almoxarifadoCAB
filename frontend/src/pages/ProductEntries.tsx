
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { ProductEntry, ProductEntryItem, Supplier, Product, Category, Order, User, Sector } from '../types';
import { parseProductEntryXML } from '../lib/api';
import { SupplierPicker } from '../components/SupplierPicker';
import toast from 'react-hot-toast';
import { FiscalCouponBox } from '../components/FiscalCouponBox';
import { findProductByBarcode } from '../lib/api';
import { Pagination, usePagination, PageBar, usePerPage } from '../components/ui/Pagination';
import { useDebounced, PageHeader, EmptyState } from '../components/ui/Common';
import { IconFile, IconUpload, IconPlus, IconBox, IconCheck } from '../components/ui/Icons';
import { qtyUnit, unitFor } from '../lib/units';
import { orderNo } from '../lib/orders';
import { SearchSelect } from '../components/ui/SearchSelect';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { UNITS_OF_MEASURE } from '../constants';

const TrashIcon: React.FC<{className?: string}> = ({ className }) => (
     <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 ${className}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);

const FilterIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
    </svg>
);

const ChevronDownIcon: React.FC<{ className?: string; isOpen?: boolean }> = ({ className, isOpen }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''} ${className ?? ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
);

const EditIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
);

const XMarkIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
);

const PackageIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
);

const ArrowLeftIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
    </svg>
);

const DocumentArrowUpIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z" />
    </svg>
);

// --- Componente de Tabela Paginada para Itens ---
const PaginatedEntryItemsTable: React.FC<{
    items: ProductEntryItem[];
    onRemove?: (productId: string) => void;
    readOnly?: boolean;
    itemsPerPage?: number;
}> = ({ items, onRemove, readOnly = false, itemsPerPage = 5 }) => {
    const [currentPage, setCurrentPage] = useState(1);
    
    // Reseta para a página 1 se a lista de itens mudar drasticamente
    useEffect(() => {
        const maxPage = Math.ceil(items.length / itemsPerPage) || 1;
        if (currentPage > maxPage) setCurrentPage(1);
    }, [items.length, itemsPerPage, currentPage]);

    const totalPages = Math.ceil(items.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const currentItems = items.slice(startIndex, startIndex + itemsPerPage);

    const getProductName = (p: Product) => p?.name || 'Produto removido';
    const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });

    // Lista vazia: quem usa a tabela mostra o próprio estado vazio
    if (items.length === 0) return null;

    return (
        <div className="flex flex-col space-y-2">
            <div className="overflow-x-auto">
                <table className="table-base">
                    <thead>
                        <tr>
                            <th>Produto</th>
                            <th className="!text-right">Qtd.</th>
                            <th className="!text-right">Custo unit.</th>
                            <th className="!text-right">Total</th>
                            {!readOnly && onRemove && <th className="w-12"><span className="sr-only">Remover</span></th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {currentItems.map((item, idx) => (
                            <tr key={`${item.productId?.id || 'unknown'}-${idx}`}>
                                <td className="text-gray-900">{getProductName(item.productId)}</td>
                                <td className="text-right whitespace-nowrap">{item.quantity.toLocaleString('pt-BR')}{item.productId?.unit ? ` ${unitFor(item.quantity, item.productId.unit)}` : ''}</td>
                                <td className="text-right">{money(item.price)}</td>
                                <td className="text-right font-semibold text-gray-900">{money(item.quantity * item.price)}</td>
                                {!readOnly && onRemove && item.productId && (
                                    <td className="text-center">
                                        <button type="button" onClick={() => onRemove(item.productId.id)} aria-label={`Remover ${getProductName(item.productId)}`} title="Remover"
                                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 transition-colors">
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
                <div className="flex justify-between items-center text-sm px-3 pb-2">
                    <span className="text-gray-600">
                        {startIndex + 1}–{Math.min(startIndex + itemsPerPage, items.length)} de {items.length} itens
                    </span>
                    <div className="flex items-center gap-1">
                        <Button type="button" variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>Anterior</Button>
                        <span className="px-2 text-gray-700 font-medium">{currentPage} / {totalPages}</span>
                        <Button type="button" variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>Próxima</Button>
                    </div>
                </div>
            )}
        </div>
    );
};

const QuickProductForm: React.FC<{
    categories: Category[];
    onSave: (productData: {
        name: string;
        description: string;
        category: Category;
        unit: string;
        price: number;
        quantity: number;
    }) => Promise<void>;
    onCancel: () => void;
}> = ({ categories, onSave, onCancel }) => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('');
    const [unit, setUnit] = useState('Unidade');
    const [price, setPrice] = useState(0);
    const [quantity, setQuantity] = useState(1);
    const [isSaving, setIsSaving] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');
    
    // Ref para focar no campo nome após salvar
    const nameInputRef = useRef<HTMLInputElement>(null);

    const handleSaveAction = async (closeAfterSave: boolean) => {
        const selectedCategory = categories.find(c => c.name === category);
        if (!selectedCategory) {
            toast.error('Selecione uma categoria.');
            return;
        }
        
        if (!name.trim()) {
            toast.error('Informe o nome do produto.');
            return;
        }

        setIsSaving(true);
        try {
            await onSave({ name, description, category: selectedCategory, unit, price, quantity });
            
            if (closeAfterSave) {
                onCancel();
            } else {
                // Limpa campos para novo cadastro, mantendo Categoria e Unidade (geralmente repetidos)
                setName('');
                setDescription('');
                setPrice(0);
                setQuantity(1);
                
                // Feedback visual
                setSuccessMsg('Produto cadastrado e incluído na nota. Cadastre o próximo.');
                setTimeout(() => setSuccessMsg(''), 3000);
                
                // Foca no primeiro campo
                setTimeout(() => {
                    if (nameInputRef.current) {
                        nameInputRef.current.focus();
                    }
                }, 100);
            }
        } finally {
            setIsSaving(false);
        }
    };
    
    return (
        <div className="space-y-6">
            {successMsg && (
                <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-800">
                    {successMsg}
                </div>
            )}

            <div className="grid grid-cols-1 gap-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <Input ref={nameInputRef} label="Nome do produto" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} placeholder="Ex.: Caneta azul" autoFocus />
                    <Select label="Categoria" value={category} onChange={e => setCategory(e.target.value)} required disabled={isSaving}>
                        <option value="" disabled>Selecione uma categoria</option>
                        {categories.map(cat => <option key={cat.id} value={cat.name}>{cat.name}</option>)}
                    </Select>
                </div>

                <Input label="Descrição" value={description} onChange={e => setDescription(e.target.value)} required disabled={isSaving} placeholder="Ex.: Caixa com 50 unidades" />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <Input label="Quantidade nesta nota" type="number" value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} required min="1" disabled={isSaving} />
                    <Select label="Unidade" value={unit} onChange={e => setUnit(e.target.value)} required disabled={isSaving}>
                        {UNITS_OF_MEASURE.map(uom => <option key={uom} value={uom}>{uom}</option>)}
                    </Select>
                    <Input label="Custo unitário (R$)" type="number" value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} required min="0" step="0.0001" disabled={isSaving} />
                </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-5 border-t border-gray-100">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="button" variant="outline" onClick={() => handleSaveAction(false)} loading={isSaving}>Salvar e cadastrar outro</Button>
                <Button type="button" onClick={() => handleSaveAction(true)} loading={isSaving}>Salvar e voltar à nota</Button>
            </div>
        </div>
    );
};

interface BulkAddModalProps {
    isOpen: boolean;
    onClose: () => void;
    availableProducts: Product[];
    onAddItems: (items: ProductEntryItem[]) => void;
}

const BulkAddModal: React.FC<BulkAddModalProps> = ({ isOpen, onClose, availableProducts, onAddItems }) => {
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
                newSelected[product.id] = { quantity: 1, price: product.price || 0 };
            }
            return newSelected;
        });
    };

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

    const nSelected = Object.keys(selectedItems).length;
    const footer = (
        <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button onClick={handleAddClick} disabled={nSelected === 0}>
                {nSelected ? `Adicionar ${nSelected === 1 ? '1 produto' : `${nSelected} produtos`}` : 'Adicionar à nota'}
            </Button>
        </div>
    );
    
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Adicionar vários produtos" subtitle="Marque os produtos e informe quantidade e custo de cada um" footer={footer}>
            <div className="space-y-4">
                <Input
                    placeholder="Buscar produto..."
                    aria-label="Buscar produto"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    icon={<SearchIcon />}
                    autoFocus
                />
                <div className="max-h-80 overflow-y-auto border-y border-gray-100 divide-y divide-gray-100 -mx-5 px-5" tabIndex={0} aria-label="Produtos disponíveis">
                    {filteredProducts.length > 0 ? filteredProducts.map(product => {
                        const selectedItem = selectedItems[product.id];
                        return (
                            <div key={product.id} className={`p-3 ${selectedItem ? 'bg-primary-50' : ''}`}>
                                <div className="flex items-center justify-between">
                                    <label className="flex items-center gap-3 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={!!selectedItem}
                                            onChange={() => handleToggleSelect(product)}
                                            className="h-5 w-5 rounded border-gray-300 accent-primary-600"
                                        />
                                        <span className="font-medium text-gray-900">{product.name}</span>
                                    </label>
                                    <span className="text-sm text-gray-600">Em estoque: {qtyUnit(product.quantity, product.unit)}</span>
                                </div>
                                {selectedItem && (
                                    <div className="mt-2 pl-8 flex items-center gap-3">
                                        <Input
                                            label="Quantidade"
                                            type="number"
                                            className="!py-1 w-24"
                                            min="1"
                                            value={selectedItem.quantity}
                                            onChange={e => handleItemChange(product.id, 'quantity', parseInt(e.target.value) || 0)}
                                        />
                                        <Input
                                            label="Custo unit. (R$)"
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
                        <p className="p-4 text-center text-gray-600">Nenhum produto encontrado.</p>
                    )}
                </div>
            </div>
        </Modal>
    );
};


const ProductEntryForm: React.FC<{
    entry?: ProductEntry;
    onSave: (entry: any) => Promise<void>;
    onCancel: () => void;
}> = ({ entry, onSave, onCancel }) => {
    const { user } = useAuth();
    const { suppliers, products, categories, addProduct, users } = useData();
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
    const [notes, setNotes] = useState('');
    const [items, setItems] = useState<ProductEntryItem[]>([]);
    const [discount, setDiscount] = useState(0);
    const [isSaving, setIsSaving] = useState(false);
    // Documento fiscal de origem (cupom/NF-e lidos pela chave de acesso)
    const [accessKey, setAccessKey] = useState('');
    const [documentType, setDocumentType] = useState<'NF-e' | 'NFC-e' | 'Cupom' | 'Manual'>('Manual');
    const [documentTotal, setDocumentTotal] = useState<number | ''>('');   // total impresso no cupom (conferência)
    const [barcode, setBarcode] = useState('');
    const [cnpjParaCadastrar, setCnpjParaCadastrar] = useState('');   // CNPJ do cupom sem fornecedor cadastrado
    
    // Controle de "Páginas" do formulário
    const [showNewProductForm, setShowNewProductForm] = useState(false);
    const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
    
    // Refs para gerenciamento de foco na adição rápida
    const productSelectRef = useRef<any>(null);

    useEffect(() => {
        if (entry) {
            setInvoiceNumber(entry.invoiceNumber);
            setSupplierId(entry.supplierId.id);
            setIssueDate(new Date(entry.issueDate).toISOString().split('T')[0]);
            setNotes(entry.notes || '');
            setItems(entry.items);
            setDiscount(entry.discount || 0);
            setAccessKey((entry as any).accessKey || '');
            setDocumentType((entry as any).documentType || 'Manual');
            setDocumentTotal((entry as any).totalValue ?? '');
        } else {
            setInvoiceNumber('');
            setSupplierId('');
            setIssueDate(new Date().toISOString().split('T')[0]);
            setNotes('');
            setItems([]);
            setDiscount(0);
            setAccessKey('');
            setDocumentType('Manual');
            setDocumentTotal('');
        }
    }, [entry]);

    const [currentItemId, setCurrentItemId] = useState('');
    const [currentItemQuantity, setCurrentItemQuantity] = useState(1);
    const [currentItemPrice, setCurrentItemPrice] = useState(0);

    const availableProducts = useMemo(() => {
        const itemIds = new Set(
            items
                .filter(i => i.productId)
                .map(i => i.productId.id)
        );
        return products.filter(p => p.isActive !== false && !itemIds.has(p.id));
    }, [products, items]);
    // Opções do seletor com busca: nome, categoria, estoque e último preço
    const productOptions = useMemo(() => availableProducts.map((p: Product) => ({
        value: p.id,
        label: p.name,
        description: `${p.category?.name || 'Sem categoria'} · estoque ${p.quantity} ${p.unit}`,
        meta: p.price ? `últ. ${Number(p.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : undefined,
        keywords: `${p.description} ${p.barcode || ''}`,
    })), [availableProducts]);

    // Calcular totais
    const subtotal = useMemo(() => {
        return items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
    }, [items]);

    const totalValue = useMemo(() => {
        return Math.max(0, subtotal - discount);
    }, [subtotal, discount]);

    const handleProductSelect = (productId: string) => {
        setCurrentItemId(productId);
        const product = products.find(p => p.id === productId);
        setCurrentItemPrice(product?.price || 0);
    };

    const handleAddItem = () => {
        if (!currentItemId || currentItemQuantity <= 0) {
            toast.error('Selecione um produto e uma quantidade válida.');
            return;
        }
        const product = products.find(p => p.id === currentItemId);
        if (product) {
            setItems([...items, { productId: product, quantity: currentItemQuantity, price: currentItemPrice }]);
        }
        // Reset campos
        setCurrentItemId('');
        setCurrentItemQuantity(1);
        setCurrentItemPrice(0);
        
        // Retorna o foco para o select de produtos para digitação rápida do próximo item
        if (productSelectRef.current) {
            productSelectRef.current.focus();
        }
    };
    
    // Permite adicionar item pressionando Enter no campo de quantidade ou preço
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault(); // Evita submit do formulário principal
            handleAddItem();
        }
    };
    
    const handleRemoveItem = (productId: string) => {
        setItems(items.filter(item => item.productId && item.productId.id !== productId));
    };

    const handleSaveNewProduct = async (productData: {
        name: string;
        description: string;
        category: Category;
        unit: string;
        price: number;
        quantity: number;
    }) => {
        const newProduct = await addProduct({ 
            name: productData.name,
            description: productData.description,
            category: productData.category.id,
            unit: productData.unit,
            price: productData.price,
            quantity: 0, // Novo produto começa com estoque zero e é via entrada
        });
        if (newProduct) {
            setItems(prev => [...prev, { 
                productId: newProduct, 
                // A quantidade aqui é a que será ADICIONADA nesta entrada.
                quantity: productData.quantity, 
                // O preço aqui é o preço de CUSTO nesta entrada.
                price: productData.price || 0 
            }]);
        }
    };
    
    const getUserName = (userId?: string | User) => {
        if (!userId) return 'N/A';
        const id = typeof userId === 'string' ? userId : userId.id;
        return users.find(u => u.id === id)?.name || 'Usuário Desconhecido';
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!invoiceNumber || !supplierId || !issueDate || items.length === 0) {
            toast.error('Preencha os campos obrigatórios e adicione pelo menos um item.');
            return;
        }
        setIsSaving(true);
        try {
            const itemsWithIds = items
                .filter(item => item.productId)
                .map(item => ({
                    productId: item.productId.id,
                    quantity: item.quantity,
                    price: item.price,
                }));

            const baseData = { 
                invoiceNumber, 
                supplierId, 
                issueDate: new Date(issueDate), 
                items: itemsWithIds, 
                notes,
                discount,
                totalValue,
                accessKey,
                documentType,
            };
            
            const entryData = entry 
                ? { ...entry, ...baseData, registeredByUserId: entry.registeredByUserId?.id || user!.id, supplierId: supplierId }
                : { ...baseData, registeredByUserId: user!.id };

            await onSave(entryData);
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleBulkAddItems = (newItems: ProductEntryItem[]) => {
        setItems(prev => [...prev, ...newItems]);
        setIsBulkAddModalOpen(false);
    };

    // Cadastro rápido de produto (abre no lugar do formulário e volta para a mesma nota)
    if (showNewProductForm) {
        return (
            <Card className="animate-fade-in">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-100 px-5 py-4 sm:px-6">
                    <div>
                        <h2 className="text-xl font-black text-gray-900">Cadastrar produto novo</h2>
                        <p className="text-sm text-gray-600">O produto é criado com estoque zero e já entra nesta nota com a quantidade informada.</p>
                    </div>
                    <Button variant="outline" onClick={() => setShowNewProductForm(false)} icon={<ArrowLeftIcon />}>Voltar à nota</Button>
                </div>
                <div className="p-5 sm:p-6">
                    <QuickProductForm
                        categories={categories}
                        onSave={handleSaveNewProduct}
                        onCancel={() => setShowNewProductForm(false)}
                    />
                </div>
            </Card>
        );
    }

    const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const sectionTitle = (n: number, title: string, extra?: React.ReactNode) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-800" aria-hidden="true">{n}</span>
                <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            </div>
            {extra}
        </div>
    );

    return (
        <Card className="animate-fade-in">
            <div className="border-b border-gray-100 px-5 py-5 sm:px-8">
                <h2 className="text-2xl font-black tracking-tight text-gray-900">{entry ? 'Editar entrada de mercadoria' : 'Nova entrada de mercadoria'}</h2>
                <p className="mt-1 text-sm text-gray-600">
                    {entry ? 'Alterar a nota ajusta o estoque pela diferença dos itens.' : 'Informe a nota fiscal ou cupom e os itens: as quantidades entram no estoque ao salvar.'}
                </p>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:px-8 sm:py-6">
                <div className="mb-6">
                    <FiscalCouponBox
                        disabled={isSaving}
                        accessKey={accessKey}
                        onApply={(info, dia) => {
                            setAccessKey(info.key);
                            setDocumentType(info.documentType);
                            setInvoiceNumber(info.number);
                            setIssueDate(dia);
                            if (info.supplier) setSupplierId(info.supplier.id);
                            else setCnpjParaCadastrar(info.cnpj);   // abre o cadastro já preenchido pela Receita
                        }}
                        onClear={() => { setAccessKey(''); setDocumentType('Manual'); }}
                    />
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                    {/* 1. Dados da nota */}
                    <section className="xl:col-span-4 space-y-4" aria-label="Dados da nota fiscal">
                        {sectionTitle(1, 'Dados da nota fiscal')}
                        <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-5">
                            <Input label="Número da nota fiscal / cupom" value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} required disabled={isSaving} placeholder="Ex.: 123456" />
                            <Input label="Data de emissão" type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required disabled={isSaving} />
                            <SupplierPicker value={supplierId} onChange={setSupplierId} required disabled={isSaving} allowCreate
                                createForCnpj={cnpjParaCadastrar} onCreateHandled={() => setCnpjParaCadastrar('')} />
                            <div>
                                <Input label="Total impresso no documento (conferência)" type="number" step="0.01" min="0" value={documentTotal}
                                    onChange={e => setDocumentTotal(e.target.value === '' ? '' : Number(e.target.value))} disabled={isSaving} placeholder="Opcional — ex.: 128,40" />
                                {documentTotal !== '' && items.length > 0 && (() => {
                                    const diff = Math.round((totalValue - Number(documentTotal)) * 100) / 100;
                                    return Math.abs(diff) < 0.01
                                        ? <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700" role="status">✔ Confere com os itens lançados</p>
                                        : <p className="mt-1 text-xs font-bold text-amber-800" role="status">Diferença de {Math.abs(diff).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} {diff > 0 ? '(itens acima do documento)' : '(faltam itens ou valores)'}</p>;
                                })()}
                            </div>
                            <Input label="Observações (opcional)" value={notes} onChange={e => setNotes(e.target.value)} disabled={isSaving} placeholder="Informações adicionais..." />
                            {accessKey && <p className="break-all rounded-lg bg-white px-3 py-2 text-[11px] text-gray-600">Chave {documentType}: <span className="font-mono">{accessKey}</span></p>}

                            <dl className="space-y-2 border-t border-gray-200 pt-4 text-sm">
                                <div className="flex justify-between gap-2 text-gray-600">
                                    <dt className="text-xs font-semibold uppercase tracking-wider">Responsável</dt>
                                    <dd className="font-bold text-gray-900">{entry ? getUserName(entry.registeredByUserId) : (user?.name || 'N/A')}</dd>
                                </div>
                                <div className="flex justify-between gap-2 text-gray-600">
                                    <dt className="text-xs font-semibold uppercase tracking-wider">Registro</dt>
                                    <dd className="font-semibold text-gray-800">{entry ? new Date(entry.createdAt).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR')}</dd>
                                </div>
                            </dl>
                        </div>
                    </section>

                    {/* 2. Itens e totais */}
                    <section className="xl:col-span-8 flex flex-col rounded-xl border border-gray-200" aria-label="Itens da nota">
                        <div className="flex-grow space-y-5 p-4 sm:p-6">
                            {sectionTitle(2, 'Itens da nota', (
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs text-gray-600">{availableProducts.length === 1 ? '1 produto disponível' : `${availableProducts.length} produtos disponíveis`}</span>
                                    <Button type="button" size="sm" variant="outline" onClick={() => setIsBulkAddModalOpen(true)}>Adicionar vários</Button>
                                    <Button type="button" size="sm" variant="outline" icon={<IconPlus className="h-4 w-4" />} onClick={() => setShowNewProductForm(true)}>Cadastrar produto novo</Button>
                                </div>
                            ))}

                            {/* Adição rápida de item */}
                            <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
                                <input
                                    value={barcode}
                                    onChange={e => setBarcode(e.target.value)}
                                    onKeyDown={async e => {
                                        if (e.key !== 'Enter') return;
                                        e.preventDefault();
                                        const code = barcode.trim();
                                        if (!code) return;
                                        try {
                                            const prod = await findProductByBarcode(code);
                                            handleProductSelect(prod.id);
                                            setBarcode('');
                                            toast.success(`${prod.name} selecionado — informe a quantidade.`);
                                        } catch (err: any) {
                                            toast.error(err.message || 'Produto não encontrado pelo código de barras.');
                                        }
                                    }}
                                    placeholder="Leitor de código de barras: bipe aqui (ou digite o EAN e tecle Enter)"
                                    className="field font-mono text-sm"
                                    inputMode="numeric"
                                    aria-label="Código de barras"
                                    disabled={isSaving}
                                />
                                <div className="grid grid-cols-2 md:flex md:flex-row md:items-end gap-3">
                                    <SearchSelect
                                        ref={productSelectRef}
                                        className="col-span-2 md:flex-grow md:w-full min-w-0"
                                        label="Produto"
                                        value={currentItemId}
                                        onChange={handleProductSelect}
                                        placeholder="Selecione ou digite para buscar..."
                                        searchPlaceholder="Buscar produto por nome, descrição ou categoria..."
                                        emptyText="Nenhum produto encontrado. Use “Cadastrar produto novo”."
                                        options={productOptions}
                                    />
                                    <Input containerClassName="md:w-32 md:shrink-0" label="Quantidade" type="number" min="1"
                                        value={currentItemQuantity} onChange={e => setCurrentItemQuantity(Number(e.target.value))} onKeyDown={handleKeyDown} />
                                    <Input containerClassName="md:w-40 md:shrink-0" label="Custo unit. (R$)" type="number" min="0" step="0.0001"
                                        value={currentItemPrice} onChange={e => setCurrentItemPrice(Number(e.target.value))} onKeyDown={handleKeyDown} className="text-right font-semibold" />
                                    <Button type="button" onClick={handleAddItem} disabled={!currentItemId || availableProducts.length === 0} icon={<IconPlus className="h-4 w-4" />}
                                        className="col-span-2 w-full md:w-auto whitespace-nowrap">
                                        Adicionar item
                                    </Button>
                                </div>
                                <p className="text-xs text-gray-600">Dica: tecle Enter na quantidade ou no custo para adicionar.</p>
                            </div>

                            {/* Itens lançados */}
                            <div className="max-h-[450px] overflow-y-auto rounded-xl border border-gray-200" tabIndex={items.length ? 0 : undefined} aria-label="Itens lançados na nota">
                                <PaginatedEntryItemsTable items={items} onRemove={handleRemoveItem} itemsPerPage={10} />
                                {items.length === 0 && (
                                    <EmptyState title="Nenhum item na nota ainda" description="Bipe o código de barras ou escolha o produto acima." icon={<IconBox className="h-7 w-7" />} />
                                )}
                            </div>
                        </div>

                        {/* Totais */}
                        <div className="rounded-b-xl border-t border-gray-200 bg-gray-50 p-4 sm:p-5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="flex flex-col rounded-xl border border-gray-200 bg-white p-4">
                                    <span className="mb-1 text-xs font-bold uppercase tracking-wider text-gray-600">Subtotal dos itens</span>
                                    <span className="text-xl font-extrabold tracking-tight text-gray-900">{money(subtotal)}</span>
                                    <span className="mt-1 text-xs text-gray-600">{items.length === 1 ? '1 produto' : `${items.length} produtos`}</span>
                                </div>
                                <div className="flex flex-col rounded-xl border border-gray-200 bg-white p-4">
                                    <label htmlFor="entry-discount" className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-600">Desconto / ajuste</label>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-xs font-bold text-gray-600" aria-hidden="true">R$</span>
                                        <input id="entry-discount" type="number" min="0" step="0.01" className="field pl-9 text-right font-extrabold"
                                            value={discount} onChange={e => setDiscount(parseFloat(e.target.value) || 0)} disabled={isSaving} />
                                    </div>
                                    {discount > 0 && <span className="mt-1.5 text-right text-xs font-semibold text-amber-800">−{discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} aplicado</span>}
                                </div>
                                <div className="flex flex-col rounded-xl bg-primary-900 dark:bg-ink-800 p-4">
                                    <span className="mb-1 text-xs font-bold uppercase tracking-wider text-primary-200">Total da nota</span>
                                    <span className="text-2xl font-extrabold tracking-tight text-white">{money(totalValue)}</span>
                                    {discount > 0 && <span className="mt-1 text-xs text-primary-200">com desconto de {discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
                                </div>
                            </div>
                        </div>
                    </section>
                </div>

                <div className="mt-8 flex flex-col-reverse sm:flex-row justify-end gap-2 border-t border-gray-100 pt-5">
                    <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                    <Button type="submit" size="lg" loading={isSaving} icon={<IconCheck className="h-5 w-5" />}>{isSaving ? 'Salvando...' : entry ? 'Salvar alterações' : 'Salvar entrada'}</Button>
                </div>
            </form>
            <BulkAddModal
                isOpen={isBulkAddModalOpen}
                onClose={() => setIsBulkAddModalOpen(false)}
                availableProducts={availableProducts}
                onAddItems={handleBulkAddItems}
            />
        </Card>
    );
};

const DeleteEntryConfirmationModal: React.FC<{
    entry: ProductEntry | null;
    onClose: () => void;
    onConfirm: (entryId: string) => Promise<void>;
}> = ({ entry, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (entry) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [entry]);

    if (!entry) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== entry.invoiceNumber.toLowerCase()) {
            setError('O número da nota fiscal não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(entry.id);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!entry} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-4">
                <p className="text-gray-800">Tem certeza que deseja excluir o registro da nota fiscal <strong>#{entry.invoiceNumber}</strong>?</p>
                <p className="text-sm text-yellow-700 bg-yellow-50 p-3 rounded-md">
                    <strong>Atenção:</strong> Esta ação é irreversível e <strong>NÃO</strong> reverterá as alterações de estoque. Se necessário, ajuste o estoque manualmente na tela de produtos.
                </p>
                <div className="p-3 bg-gray-100 border border-gray-200 rounded-md">
                    <p className="text-sm font-medium text-gray-800">Para confirmar, digite o número da nota fiscal abaixo:</p>
                </div>
                <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={entry.invoiceNumber} disabled={isDeleting} />
                {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
                <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting} className="!bg-slate-100 !text-slate-600 hover:!bg-slate-200 border-0 font-bold rounded-xl px-6">Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== entry.invoiceNumber.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Eu entendo, excluir este registro'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

// --- Módulo de Importação Digital: Relatório de Inconsistência ---
interface InconsistencyReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    importData: any;
    categories: Category[];
    allProducts: Product[];
    onFinalize: (finalData: any) => Promise<void>;
}

const InconsistencyReportModal: React.FC<InconsistencyReportModalProps> = ({ isOpen, onClose, importData, categories, allProducts, onFinalize }) => {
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
                    data: supplierData.status === 'new' ? supplierData.info : null
                },
                items: localItems.map(item => ({
                    productId: item.action === 'use_existing' ? item.selectedProductId : null,
                    newProduct: item.action === 'create_new' ? {
                        name: item.xmlData.name,
                        categoryId: item.newProductCategory,
                        unit: item.xmlData.unit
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

    const pendentes = localItems.filter((item) => (item.action === 'use_existing' ? !item.selectedProductId : !item.newProductCategory)).length;
    const novoFornecedor = supplierData?.status !== 'matched';

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            size="xl"
            title={`Conferência da NF-e nº ${importData.invoice.number}`}
            subtitle="Confira como cada item do XML entra no estoque antes de salvar"
            footer={
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {pendentes > 0 && <p className="mr-auto text-sm font-semibold text-amber-800" role="status">{pendentes === 1 ? '1 item precisa de decisão' : `${pendentes} itens precisam de decisão`}</p>}
                    <Button variant="secondary" onClick={onClose} disabled={isSaving}>Cancelar importação</Button>
                    <Button onClick={handleConfirm} disabled={!isReady} loading={isSaving} icon={<IconCheck className="h-4 w-4" />}>
                        {isSaving ? 'Processando...' : 'Salvar entrada'}
                    </Button>
                </div>
            }
        >
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`rounded-xl border p-4 ${novoFornecedor ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
                        <h4 className="mb-1 text-xs font-bold uppercase tracking-wider text-gray-600">Fornecedor</h4>
                        <p className="font-bold text-gray-900">{supplierData?.info.name}</p>
                        <p className={`mt-1 text-xs font-semibold ${novoFornecedor ? 'text-amber-800' : 'text-emerald-800'}`}>
                            {novoFornecedor ? '⚠ Não cadastrado: será criado ao salvar' : '✓ Já cadastrado'}
                        </p>
                    </div>
                    <dl className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm">
                        <h4 className="mb-1 text-xs font-bold uppercase tracking-wider text-gray-600">Nota fiscal</h4>
                        <div className="flex justify-between gap-2"><dt className="text-gray-700">Emissão</dt><dd className="font-bold text-gray-900">{new Date(importData.invoice.issueDate).toLocaleDateString('pt-BR')}</dd></div>
                        <div className="mt-1 flex justify-between gap-2"><dt className="text-gray-700">Itens</dt><dd className="font-bold text-gray-900">{importData.items.length}</dd></div>
                    </dl>
                </div>

                <section aria-label="Itens da nota">
                    <h3 className="mb-3 font-bold text-gray-900">Produtos da nota</h3>
                    <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200">
                        {localItems.map((item, idx) => {
                            const falta = item.action === 'use_existing' ? !item.selectedProductId : !item.newProductCategory;
                            return (
                                <li key={idx} className={`p-4 ${falta ? 'bg-amber-50' : 'bg-white'}`}>
                                    <div className="flex flex-col lg:flex-row gap-4 items-start">
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold text-gray-900 break-words">{item.xmlData.name}</p>
                                            <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-gray-600">
                                                <span className="font-mono">Cód. {item.xmlData.xmlCode}</span>
                                                <span>Qtd.: <strong className="text-gray-900">{item.xmlData.quantity}</strong></span>
                                                <span>Custo: <strong className="text-gray-900">{item.xmlData.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></span>
                                            </p>
                                        </div>

                                        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
                                            <div className="flex flex-col gap-1">
                                                <span className="field-label !mb-0" id={`acao-${idx}`}>O que fazer</span>
                                                <div className="flex rounded-lg border border-gray-200 bg-gray-100 p-1" role="group" aria-labelledby={`acao-${idx}`}>
                                                    <button type="button" aria-pressed={item.action === 'use_existing'} onClick={() => handleItemActionChange(idx, 'use_existing')}
                                                        className={`rounded-md px-3 py-1.5 text-xs font-bold transition-all ${item.action === 'use_existing' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-700'}`}>
                                                        Usar produto existente
                                                    </button>
                                                    <button type="button" aria-pressed={item.action === 'create_new'} onClick={() => handleItemActionChange(idx, 'create_new')}
                                                        className={`rounded-md px-3 py-1.5 text-xs font-bold transition-all ${item.action === 'create_new' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-700'}`}>
                                                        Cadastrar novo
                                                    </button>
                                                </div>
                                            </div>
                                            {item.action === 'use_existing' ? (
                                                <Select containerClassName="flex-1 sm:w-64" label="Produto do estoque" value={item.selectedProductId} onChange={(e) => handleProductChange(idx, e.target.value)} className="text-sm">
                                                    <option value="">Selecione um produto...</option>
                                                    {allProducts.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                                </Select>
                                            ) : (
                                                <Select containerClassName="flex-1 sm:w-64" label="Categoria do produto novo" value={item.newProductCategory} onChange={(e) => handleCategoryChange(idx, e.target.value)} className="text-sm">
                                                    <option value="">Selecione uma categoria...</option>
                                                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                                </Select>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </div>
        </Modal>
    );
};

type ViewMode = 'list' | 'form';


const ProductEntries: React.FC = () => {
    const { productEntries, products, categories, suppliers, orders, sectors, addProductEntry, updateProductEntry, deleteProductEntry, finalizeProductEntryImport } = useData();
    // Substituindo isModalOpen por viewMode
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [editingEntry, setEditingEntry] = useState<ProductEntry | undefined>(undefined);
    const [deletingEntry, setDeletingEntry] = useState<ProductEntry | null>(null);
    const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);

    // Estados de Filtro
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [filterSupplierId, setFilterSupplierId] = useState('');

    // Estados para Importação XML
    const [isImporting, setIsImporting] = useState(false);
    const [importData, setImportData] = useState<any>(null);
    const [showImportModal, setShowImportModal] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleImportXML = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsImporting(true);
        try {
            const data = await parseProductEntryXML(file);
            setImportData(data);
            setShowImportModal(true);
        } catch (error: any) {
            toast.error(`Não foi possível ler o XML: ${error.message}`, { duration: 7000 });
        } finally {
            setIsImporting(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleFinalizeImport = async (finalData: any) => {
        setIsImporting(true);
        try {
            const newEntry = await finalizeProductEntryImport(finalData);
            if (newEntry) {
                toast.success('Nota fiscal lançada: os produtos entraram no estoque.');
                setShowImportModal(false);
                setImportData(null);
                // O contexto já deve atualizar a lista via useData, mas se não, poderíamos dar um reload
            }
        } catch (error: any) {
            toast.error(`Erro ao finalizar a importação: ${error.message}`, { duration: 7000 });
        } finally {
            setIsImporting(false);
        }
    };

    const handleSave = async (entryData: Omit<ProductEntry, 'id' | 'createdAt'> | ProductEntry) => {
        if ('id' in entryData) {
            await updateProductEntry(entryData);
        } else {
            const isDuplicate = productEntries.some(
                entry =>
                    entry.invoiceNumber.trim().toLowerCase() === entryData.invoiceNumber.trim().toLowerCase() &&
                    // FIX: Safely access the `id` property of the supplierId object.
                    entry.supplierId?.id === (entryData as any).supplierId
            );

            if (isDuplicate) {
                toast.error('Já existe uma nota fiscal com este número para este fornecedor.', { duration: 6000 });
                return; 
            }
            await addProductEntry(entryData);
        }
        // Retorna para a lista após salvar
        setViewMode('list');
        setEditingEntry(undefined);
    };

    const handleConfirmDelete = async (entryId: string) => {
        await deleteProductEntry(entryId);
    };
    
    const openAddForm = () => {
        setEditingEntry(undefined);
        setViewMode('form');
    };
    
    const openEditForm = (entry: ProductEntry) => {
        setEditingEntry(entry);
        setViewMode('form');
    };

    const closeForm = () => {
        setViewMode('list');
        setEditingEntry(undefined);
    };

    const toggleExpandEntry = (entryId: string) => {
        setExpandedEntryId(prevId => (prevId === entryId ? null : entryId));
    };

    const getSupplierName = (supplier: Supplier) => supplier?.name || 'N/A';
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

    const sortedEntries = useMemo(() => 
        [...productEntries].sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime()),
    [productEntries]);

    // A busca só é aplicada depois que a digitação pausa (não trava ao digitar)
    const debouncedSearch = useDebounced(searchTerm, 250);
    const filteredEntries = useMemo(() => {
        const searchTerm = debouncedSearch;
        return sortedEntries.filter(entry => {
            const entryTime = new Date(entry.issueDate).setHours(0,0,0,0);
            const start = startDate ? new Date(startDate).setHours(0,0,0,0) : null;
            const end = endDate ? new Date(endDate).setHours(23,59,59,999) : null;
            
            // Filtro de Texto (Nota ou Fornecedor)
            const lowercasedFilter = searchTerm.toLowerCase();
            const matchesSearch = !searchTerm ||
                entry.invoiceNumber.toLowerCase().includes(lowercasedFilter) ||
                getSupplierName(entry.supplierId).toLowerCase().includes(lowercasedFilter);
            
            // Filtro de Data
            const matchesStartDate = !start || entryTime >= start;
            const matchesEndDate = !end || entryTime <= end;

            // Filtro de Fornecedor Específico
            const matchesSupplier = !filterSupplierId || entry.supplierId?.id === filterSupplierId;
            
            return matchesSearch && matchesStartDate && matchesEndDate && matchesSupplier;
        });
    }, [sortedEntries, debouncedSearch, startDate, endDate, filterSupplierId]);
    
    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
        setFilterSupplierId('');
    };

    // Paginação: 20 notas por vez (a lista fica leve mesmo com centenas de registros)
    const [entriesPerPage, setEntriesPerPage] = usePerPage('entries', 20);
    const pg = usePagination(filteredEntries, entriesPerPage, `${debouncedSearch}|${filterSupplierId}|${startDate}|${endDate}|${entriesPerPage}`);
    const goToPage = (n: number) => { pg.setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };

    // Renderização do Formulário em Modo Tela Cheia
    if (viewMode === 'form') {
        return (
            <div className="space-y-4 animate-fade-in">
                <div className="flex items-center space-x-2 mb-4">
                    <Button variant="outline" onClick={closeForm} icon={<ArrowLeftIcon />}>Voltar para a lista</Button>
                </div>
                <ProductEntryForm 
                    entry={editingEntry} 
                    onSave={handleSave} 
                    onCancel={closeForm} 
                />
            </div>
        );
    }

    const hasActiveFilters = !!(searchTerm || filterSupplierId || startDate || endDate);

    // Renderização da Lista (Tabela)
    return (
        <div className="space-y-6">
            <PageHeader title="Entradas de materiais" icon={<IconFile />}
                subtitle={<>Notas fiscais e cupons que abastecem o estoque · <b className="text-gray-800">{filteredEntries.length === 1 ? '1 registro' : `${filteredEntries.length} registros`}</b>{hasActiveFilters ? ' com filtros ativos' : ''}</>}
                actions={<>
                    <input type="file" ref={fileInputRef} onChange={handleImportXML} accept=".xml" className="hidden" aria-hidden="true" tabIndex={-1} />
                    <Button variant="outline" loading={isImporting} icon={<IconUpload className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()} title="Importar o XML da NF-e">
                        {isImporting ? 'Processando...' : 'Importar XML da NF-e'}
                    </Button>
                    <Button icon={<IconPlus className="h-4 w-4" />} onClick={openAddForm}>Entrada manual</Button>
                </>} />

            <Card>
                {/* Área de Filtros */}
                <div className="p-3 sm:p-4">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-600 whitespace-nowrap">
                            <FilterIcon />
                            Filtros
                            {hasActiveFilters && (
                                <span className="bg-primary-100 text-primary-700 text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                                    {(() => { const n = [searchTerm, filterSupplierId, startDate, endDate].filter(Boolean).length; return n === 1 ? '1 ativo' : `${n} ativos`; })()}
                                </span>
                            )}
                        </div>
                        {hasActiveFilters && (
                            <button onClick={clearFilters} className="flex items-center gap-1 text-xs text-primary-700 hover:underline font-semibold transition-colors whitespace-nowrap">
                                <XMarkIcon /> Limpar tudo
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <Input
                            id="entries-search"
                            containerClassName="col-span-2 md:col-span-1"
                            label="Pesquisar"
                            placeholder="Buscar por nota ou fornecedor..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="bg-white"
                            icon={<SearchIcon />}
                        />
                        <div className="col-span-2 md:col-span-1"><SupplierPicker value={filterSupplierId} onChange={setFilterSupplierId} allowAll /></div>
                        <Input
                            id="entries-start"
                            type="date"
                            label="Emitida a partir de"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                            className="bg-white"
                        />
                        <Input
                            id="entries-end"
                            type="date"
                            label="Emitida até"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            className="bg-white"
                        />
                    </div>
                </div>
            </Card>
            
            <div className="px-1"><PageBar page={pg.page} totalPages={pg.totalPages} perPage={pg.perPage} total={pg.total} onPageChange={goToPage} label="notas" /></div>

            {filteredEntries.length === 0 && (
                <Card>
                    {productEntries.length
                        ? <EmptyState title="Nenhuma entrada encontrada" description="Ajuste a busca, o fornecedor ou o período." action={<Button variant="outline" onClick={clearFilters}>Limpar filtros</Button>} />
                        : <EmptyState title="Nenhuma entrada lançada ainda" description="Importe o XML da NF-e ou lance a nota manualmente: os produtos entram no estoque na hora." icon={<IconFile className="h-7 w-7" />}
                            action={<Button icon={<IconPlus className="h-4 w-4" />} onClick={openAddForm}>Entrada manual</Button>} />}
                </Card>
            )}

            {/* Tabela (telas grandes) */}
            <div className={filteredEntries.length ? 'hidden lg:block' : 'hidden'}>
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="bg-primary-900/5 border-b border-gray-200">
                                    <th scope="col" className="w-12 px-4 py-3"><span className="sr-only">Detalhes</span></th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Nota fiscal</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Fornecedor</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Emissão</th>
                                    <th scope="col" className="px-4 py-3 text-center text-xs font-bold text-gray-600 uppercase tracking-wider">Itens / Qtd.</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Valor total</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {pg.pageItems.map((entry, idx) => {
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
                                                    onClick={() => toggleExpandEntry(entry.id)}
                                                    className={`p-1.5 rounded-lg transition-colors ${
                                                        isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-500 hover:bg-gray-200 hover:text-gray-700'
                                                    }`}
                                                    title={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'} aria-label={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'} aria-expanded={isExpanded}
                                                >
                                                    <ChevronDownIcon isOpen={isExpanded} />
                                                </button>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="text-sm font-bold text-gray-900">#{entry.invoiceNumber}</span>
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
                                                    <span className="text-xs text-gray-600">{distinctProducts} produto{distinctProducts !== 1 ? 's' : ''}</span>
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
                                                    <button onClick={() => openEditForm(entry)} title="Editar" aria-label={`Editar nota ${entry.invoiceNumber}`}
                                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-primary-700">
                                                        <EditIcon />
                                                    </button>
                                                    <button onClick={() => setDeletingEntry(entry)} title="Excluir" aria-label={`Excluir nota ${entry.invoiceNumber}`}
                                                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600">
                                                        <TrashIcon className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <tr>
                                                <td colSpan={7} className="p-0 border-b border-primary-100">
                                                    <div className="bg-gradient-to-br from-primary-50 to-slate-50 p-5 border-l-4 border-primary-400">
                                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                                            {/* Itens da Nota */}
                                                            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                                                    <h4 className="font-bold text-gray-800 text-sm">Itens desta Nota Fiscal</h4>
                                                                    <span className="ml-auto text-xs text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full">{entry.items.length === 1 ? '1 produto' : `${entry.items.length} produtos`}</span>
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
                                                                    <span className="ml-auto text-xs text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full">{associatedOrders.length === 1 ? '1 pedido' : `${associatedOrders.length} pedidos`}</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    {associatedOrders.length > 0 ? (
                                                                        <ul className="space-y-2 max-h-56 overflow-y-auto">
                                                                            {associatedOrders.map(order => (
                                                                                <li key={order.id} className="text-sm text-gray-700 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100 flex items-center gap-2">
                                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                                                                                    <span>Pedido <strong>{orderNo(order)}</strong> — {getSectorName(order.sectorId)}</span>
                                                                                    <span className="ml-auto text-xs text-gray-600">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                                                </li>
                                                                            ))}
                                                                        </ul>
                                                                    ) : (
                                                                        <p className="text-sm text-gray-600 italic py-4 text-center">Nenhum pedido associado encontrado.</p>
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

                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
            
            {/* Cartões (celular: 1 coluna · tablet: 2 colunas) */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredEntries.length > 0 ? pg.pageItems.map(entry => {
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
                                            <span className="font-bold text-base text-gray-900">NF #{entry.invoiceNumber}</span>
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
                                        onClick={() => toggleExpandEntry(entry.id)}
                                        className={`p-1.5 rounded-lg flex-shrink-0 transition-colors ${
                                            isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ChevronDownIcon isOpen={isExpanded} />
                                    </button>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                    <span>📅 {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span>📦 {totalQty} unid. / {entry.items.length === 1 ? '1 produto' : `${entry.items.length} produtos`}</span>
                                </div>
                                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2">
                                    <button
                                        onClick={() => openEditForm(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-700 transition-colors"
                                    >
                                        <EditIcon /> Editar
                                    </button>
                                    <button
                                        onClick={() => setDeletingEntry(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600 transition-colors"
                                    >
                                        <TrashIcon className="h-4 w-4" /> Excluir
                                    </button>
                                </div>
                            </div>
                            {isExpanded && (
                                <div className="bg-gradient-to-br from-primary-50 to-slate-50 border-t border-primary-100 p-4 border-l-4 border-l-primary-400 flex flex-col gap-3">
                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Itens da Nota</h4>
                                            <span className="ml-auto text-xs text-gray-600">{entry.items.length === 1 ? '1 produto' : `${entry.items.length} produtos`}</span>
                                        </div>
                                        <div className="p-2">
                                            <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={5} />
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Pedidos Associados</h4>
                                            <span className="ml-auto text-xs text-gray-600">{associatedOrders.length}</span>
                                        </div>
                                        <div className="p-2">
                                            {associatedOrders.length > 0 ? (
                                                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                                                    {associatedOrders.map(order => (
                                                        <li key={order.id} className="text-xs text-gray-700 px-2 py-1.5 bg-amber-50 rounded-lg border border-amber-100 flex justify-between">
                                                            <span>Pedido <strong>{orderNo(order)}</strong> — {getSectorName(order.sectorId)}</span>
                                                            <span className="text-gray-600">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-xs text-gray-600 italic py-3 text-center">Nenhum pedido associado.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>
                    );
                }) : null}
            </div>

            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={goToPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setEntriesPerPage} />

            <DeleteEntryConfirmationModal
                entry={deletingEntry}
                onClose={() => setDeletingEntry(null)}
                onConfirm={handleConfirmDelete}
            />

            <InconsistencyReportModal
                isOpen={showImportModal}
                onClose={() => setShowImportModal(false)}
                importData={importData}
                categories={categories}
                allProducts={products}
                onFinalize={handleFinalizeImport}
            />
        </div>
    );
};


export default ProductEntries;
