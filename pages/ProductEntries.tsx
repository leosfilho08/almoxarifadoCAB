
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { ProductEntry, ProductEntryItem, Supplier, Product, Category, Order, User, Sector } from '../types';
import { parseProductEntryXML, finalizeProductEntryImport } from '../lib/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { Pagination } from '../components/ui/Pagination';
import { UNITS_OF_MEASURE } from '../constants';

const TrashIcon: React.FC<{className?: string}> = ({ className }) => (
     <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 ${className}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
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

    const getProductName = (p: Product) => p?.name || 'Produto Removido/Desconhecido';

    if (items.length === 0) return <p className="text-[13px] text-center text-gray-600 py-4">Nenhum item na lista.</p>;

    return (
        <div className="flex flex-col space-y-2">
            <div className="overflow-x-auto border rounded-md shadow-sm">
                <table className="min-w-full divide-y divide-apple-separator/50">
                    <thead className="bg-apple-bg/50">
                        <tr>
                            <th className="px-4 py-2 text-left text-[12px] font-medium text-gray-600 uppercase tracking-wider">Produto</th>
                            <th className="px-4 py-2 text-right text-[12px] font-medium text-gray-600 uppercase tracking-wider">Qtd.</th>
                            <th className="px-4 py-2 text-right text-[12px] font-medium text-gray-600 uppercase tracking-wider">Preço Unit.</th>
                            <th className="px-4 py-2 text-right text-[12px] font-medium text-gray-600 uppercase tracking-wider">Total</th>
                            {!readOnly && onRemove && <th className="px-4 py-2 w-10"></th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-apple-separator/30">
                        {currentItems.map((item, idx) => (
                            <tr key={`${item.productId?.id || 'unknown'}-${idx}`} className={`transition-colors ${
                                idx % 2 === 0 ? 'bg-white hover:bg-apple-blue/10/30' : 'bg-apple-bg/50/60 hover:bg-apple-blue/10/30'
                            }`}>
                                <td className="px-4 py-2 text-[13px] text-gray-900">{getProductName(item.productId)}</td>
                                <td className="px-4 py-2 text-[13px] text-gray-600 text-right">{item.quantity}</td>
                                <td className="px-4 py-2 text-[13px] text-gray-600 text-right">
                                    {item.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                </td>
                                <td className="px-4 py-2 text-[13px] font-semibold text-gray-900 text-right">
                                    {(item.quantity * item.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                </td>
                                {!readOnly && onRemove && item.productId && (
                                    <td className="px-4 py-2 text-center">
                                        <button type="button" onClick={() => onRemove(item.productId.id)} className="text-apple-red hover:text-red-700 transition-colors">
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
                <div className="flex justify-between items-center text-[13px] px-1 pt-1">
                    <span className="text-gray-600">
                        Mostrando {startIndex + 1}-{Math.min(startIndex + itemsPerPage, items.length)} de {items.length} itens
                    </span>
                    <div className="space-x-1">
                        <Button 
                            type="button" 
                            variant="secondary" 
                            className="!px-2 !py-1 text-[12px]" 
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                        >
                            Anterior
                        </Button>
                        <span className="px-2 text-gray-600 font-medium">{currentPage} / {totalPages}</span>
                        <Button 
                            type="button" 
                            variant="secondary" 
                            className="!px-2 !py-1 text-[12px]" 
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
            alert('Por favor, selecione uma categoria.');
            return;
        }
        
        if (!name.trim()) {
            alert('Por favor, informe o nome do produto.');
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
                setSuccessMsg('Produto salvo com sucesso! Adicione o próximo.');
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
                <div className="bg-apple-green/10 text-apple-green p-3 rounded-md text-center text-[13px] font-semibold animate-pulse border border-green-200">
                    {successMsg}
                </div>
            )}
            
            <div className="grid grid-cols-1 gap-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                     <Input ref={nameInputRef} label="Nome do Produto" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} placeholder="Ex: Caneta Azul" />
                     <SearchableSelect
                        label="Categoria"
                        value={category}
                        onChange={setCategory}
                        options={[...categories].sort((a, b) => a.name.localeCompare(b.name)).map(cat => ({ value: cat.name, label: cat.name }))}
                        disabled={isSaving}
                        emptyText="Nenhuma categoria encontrada."
                    />
                </div>

                <Input label="Descrição" value={description} onChange={e => setDescription(e.target.value)} required disabled={isSaving} placeholder="Ex: Caixa com 50 unidades" />
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                     <Input label="Qtd. na Entrada" type="number" value={quantity} onChange={e => setQuantity(parseFloat(e.target.value) || 0)} required min="0.01" step="any" disabled={isSaving} />
                     <Select label="Unidade" value={unit} onChange={e => setUnit(e.target.value)} required disabled={isSaving}>
                        {UNITS_OF_MEASURE.map(uom => <option key={uom} value={uom}>{uom}</option>)}
                    </Select>
                     <Input label="Preço de Custo (R$)" type="number" value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} required min="0" step="0.0001" disabled={isSaving} />
                </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t border-apple-separator/30 mt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving} className="sm:w-auto w-full !bg-slate-100 !text-gray-600 hover:!bg-slate-200 border-0 font-bold rounded-xl">Cancelar</Button>
                <Button 
                    type="button" 
                    variant="secondary" 
                    className="bg-apple-blue text-white hover:bg-apple-blue focus:ring-blue-500 border-transparent sm:w-auto w-full"
                    onClick={() => handleSaveAction(false)} 
                    disabled={isSaving}
                >
                    Salvar e Continuar
                </Button>
                <Button 
                    type="button" 
                    onClick={() => handleSaveAction(true)} 
                    disabled={isSaving}
                    className="sm:w-auto w-full"
                >
                    Salvar e Voltar
                </Button>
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

    const footer = (
        <div className="flex justify-end space-x-2">
            <Button variant="secondary" onClick={onClose} className="!bg-slate-100 !text-gray-600 hover:!bg-slate-200 border-0 font-bold rounded-xl">Cancelar</Button>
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
                <div className="max-h-80 overflow-y-auto border-t border-b divide-y -mx-6 px-6">
                    {filteredProducts.length > 0 ? filteredProducts.map(product => {
                        const selectedItem = selectedItems[product.id];
                        return (
                            <div key={product.id} className={`p-3 ${selectedItem ? 'bg-apple-blue/10' : ''}`}>
                                <div className="flex items-center justify-between">
                                    <label className="flex items-center gap-3 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={!!selectedItem}
                                            onChange={() => handleToggleSelect(product)}
                                            className="h-4 w-4 rounded border-gray-300 text-apple-blue focus:ring-blue-500"
                                        />
                                        <span className="font-medium text-gray-900">{product.name}</span>
                                    </label>
                                    <span className="text-[13px] text-gray-600">Em estoque: {product.quantity}</span>
                                </div>
                                {selectedItem && (
                                    <div className="mt-2 pl-8 flex items-center gap-3">
                                        <Input
                                            label="Qtd."
                                            type="number"
                                            className="!py-1 w-24"
                                            min="0.01"
                                            step="any"
                                            value={selectedItem.quantity}
                                            onChange={e => handleItemChange(product.id, 'quantity', parseFloat(e.target.value) || 0)}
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
    const [freight, setFreight] = useState(0);
    const [isSaving, setIsSaving] = useState(false);
    
    // Controle de "Páginas" do formulário
    const [showNewProductForm, setShowNewProductForm] = useState(false);
    const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
    
    // Refs para gerenciamento de foco na adição rápida
    const productSelectRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (entry) {
            setInvoiceNumber(entry.invoiceNumber);
            setSupplierId(entry.supplierId.id);
            setIssueDate(new Date(entry.issueDate).toISOString().split('T')[0]);
            setNotes(entry.notes || '');
            setItems(entry.items);
            setDiscount(entry.discount || 0);
            setFreight(entry.freight || 0);
        } else {
            setInvoiceNumber('');
            setSupplierId('');
            setIssueDate(new Date().toISOString().split('T')[0]);
            setNotes('');
            setItems([]);
            setDiscount(0);
            setFreight(0);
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
        return products.filter(p => !itemIds.has(p.id));
    }, [products, items]);

    // Calcular totais
    const subtotal = useMemo(() => {
        return items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
    }, [items]);

    const totalValue = useMemo(() => {
        return Math.max(0, subtotal + freight - discount);
    }, [subtotal, freight, discount]);

    const handleProductSelect = (productId: string) => {
        setCurrentItemId(productId);
        const product = products.find(p => p.id === productId);
        setCurrentItemPrice(product?.price || 0);
    };

    const handleAddItem = () => {
        if (!currentItemId || currentItemQuantity <= 0) {
            alert('Selecione um produto e uma quantidade válida.');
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
            alert('Preencha todos os campos obrigatórios e adicione pelo menos um item.');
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
                freight,
                totalValue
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

    // Renderização Condicional: Se "showNewProductForm" for true, renderiza a tela de cadastro rápido
    if (showNewProductForm) {
        return (
            <Card className="p-6 border-t-4 border-blue-800 shadow-lg animate-fade-in">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 pb-4 border-b gap-4">
                     <div>
                        <h2 className="text-[22px] font-semibold text-gray-900">Novo Produto</h2>
                        <p className="text-[13px] text-gray-600">Cadastre um novo produto para adicionar imediatamente à nota fiscal</p>
                    </div>
                     <Button variant="secondary" onClick={() => setShowNewProductForm(false)} className="flex items-center">
                        <ArrowLeftIcon />
                        Voltar para Nota Fiscal
                    </Button>
                </div>
                
                <QuickProductForm 
                    categories={categories}
                    onSave={handleSaveNewProduct}
                    onCancel={() => setShowNewProductForm(false)}
                />
            </Card>
        );
    }

    return (
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden animate-fade-in border border-apple-separator/30">
            {/* Header Módulo */}
            <div className="bg-gradient-to-r from-primary-900 to-primary-800 p-6 sm:px-10 flex justify-between items-center text-white">
                 <div>
                     <h2 className="text-2xl font-semibold tracking-tight">
                        {entry ? 'Editar Entrada de Mercadoria' : 'Nova Entrada de Mercadoria'}
                    </h2>
                    <p className="text-primary-100 mt-1 text-[13px] font-medium">
                         {entry ? 'Modificando registro da nota fiscal existente.' : 'Registre uma nova nota fiscal e adicione os itens ao estoque.'}
                    </p>
                 </div>
                 <div className="hidden sm:block">
                     <svg className="w-12 h-12 text-primary-300/30" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                 </div>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 sm:px-10">
                {/* Indicador de Progresso Visual no Topo */}
                <div className="hidden sm:flex justify-between items-center mb-10 px-2 max-w-2xl mx-auto relative">
                    {/* Linha de fundo */}
                    <div className="absolute top-4 left-0 right-0 h-0.5 bg-gray-50 -z-0"></div>
                    
                    {/* Step 1 */}
                    <div className="flex flex-col items-center flex-1 relative z-10">
                        <div className="w-9 h-9 rounded-full bg-primary-800 text-white flex items-center justify-center font-bold mb-2 shadow-lg ring-4 ring-white">1</div>
                        <span className="text-[12px] font-semibold text-primary-900 uppercase tracking-wider">Identificação</span>
                        <p className="text-[10px] text-gray-500 font-medium">Dados da Nota Fiscal</p>
                    </div>
                    
                    {/* Linha de progresso ativa (exemplo estático como estamos em tela única) */}
                    <div className="h-0.5 bg-primary-200 flex-1 mb-8 relative z-0"></div>
                    
                    {/* Step 2 */}
                    <div className="flex flex-col items-center flex-1 relative z-10">
                        <div className="w-9 h-9 rounded-full bg-white text-apple-blue flex items-center justify-center font-bold mb-2 shadow-sm border-2 border-primary-200 ring-4 ring-white">2</div>
                        <span className="text-[12px] font-bold text-gray-600 uppercase tracking-wider">Itens & Estoque</span>
                        <p className="text-[10px] text-gray-500 font-medium">Produtos e Quantidades</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
                    {/* Coluna 1: Dados da Nota (Step 1) */}
                    <div className="xl:col-span-4 space-y-6">
                        <div className="flex items-center space-x-3 mb-2">
                             <div className="w-8 h-8 rounded-full bg-apple-blue/10 text-apple-blue flex items-center justify-center font-bold shadow-inner">1</div>
                             <h3 className="text-lg font-bold text-gray-900">Dados da Nota Fiscal</h3>
                        </div>
                        
                        <div className="space-y-5 bg-apple-bg/50/50 p-6 rounded-xl border border-apple-separator/30 shadow-sm">
                            <Input label="Número da Nota Fiscal" value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} required disabled={isSaving} placeholder="Ex: 123456" />
                            <Input label="Data de Emissão" type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required disabled={isSaving} />
                            <SearchableSelect
                                label="Fornecedor"
                                value={supplierId}
                                onChange={setSupplierId}
                                options={suppliers.map(s => ({ value: s.id, label: s.name }))}
                                placeholder="Selecione ou digite para buscar..."
                                disabled={isSaving}
                                emptyText="Nenhum fornecedor encontrado."
                            />
                            <Input label="Observações (Opcional)" value={notes} onChange={e => setNotes(e.target.value)} disabled={isSaving} placeholder="Informações adicionais..." />
                            
                            <div className="pt-4 border-t border-apple-separator/50 mt-4 text-[13px] space-y-3">
                                <div className="flex justify-between text-gray-600">
                                    <span className="text-[12px] uppercase tracking-wider font-semibold">Responsável</span>
                                    <span className="font-bold text-gray-900">{entry ? getUserName(entry.registeredByUserId) : (user?.name || 'N/A')}</span>
                                </div>
                                <div className="flex justify-between text-gray-600">
                                    <span className="text-[12px] uppercase tracking-wider font-semibold">Registro</span>
                                    <span className="font-semibold">{entry ? new Date(entry.createdAt).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR')}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Coluna 2 e 3: Itens e Totais (Step 2) */}
                    <div className="xl:col-span-8 flex flex-col h-full bg-white rounded-xl border border-apple-separator/30 shadow-sm">
                        <div className="p-6 flex-grow space-y-6">
                             <div className="flex justify-between items-center pb-2">
                                <div className="flex items-center space-x-3">
                                    <div className="w-8 h-8 rounded-full bg-apple-blue/10 text-apple-blue flex items-center justify-center font-bold shadow-inner">2</div>
                                    <h3 className="text-lg font-bold text-gray-900">Adicionar Itens</h3>
                                </div>
                                <div className="flex space-x-2">
                                    <span className="hidden lg:flex items-center text-[10px] font-semibold text-gray-600 uppercase tracking-tight mr-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-apple-separator/50 shadow-sm">
                                        {availableProducts.length} produtos disponíveis
                                    </span>
                                    <Button type="button" variant="secondary" className="!py-1.5 !px-3 text-[12px] !bg-white !text-gray-600 border border-slate-200 shadow-sm hover:!bg-gray-50 transition-all font-bold" onClick={() => setIsBulkAddModalOpen(true)}>
                                         Adição em Lote
                                    </Button>
                                    <Button type="button" variant="secondary" className="!py-1.5 !px-3 text-[12px] !bg-white !text-gray-600 border border-slate-200 shadow-sm hover:!bg-gray-50 transition-all font-bold" onClick={() => setShowNewProductForm(true)}>
                                         Cadastrar Novo
                                    </Button>
                                </div>
                            </div>
                            
                            {/* Formulário de Adição Rápida de Item */}
                             <div className="bg-gray-50 p-5 rounded-2xl border border-apple-separator/50 shadow-sm">
                                <div className="flex flex-col md:flex-row items-end gap-4">
                                    <div className="flex-grow w-full">
                                        <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Buscar Produto</label>
                                        <SearchableSelect
                                            ref={productSelectRef}
                                            value={currentItemId}
                                            onChange={handleProductSelect}
                                            options={[...availableProducts].sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ value: p.id, label: p.name }))}
                                            placeholder="Selecione ou digite para buscar..."
                                            emptyText="Nenhum produto encontrado."
                                            className="bg-white"
                                        />
                                    </div>
                                    <div className="w-full md:w-32">
                                        <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Quantidade</label>
                                        <Input 
                                            type="number" 
                                            min="0.01" 
                                            step="any" 
                                            value={currentItemQuantity} 
                                            onChange={e => setCurrentItemQuantity(Number(e.target.value))} 
                                            onKeyDown={handleKeyDown}
                                            className="!mb-0 bg-white border-apple-separator/50 focus:ring-apple-blue/40 shadow-sm h-11" 
                                        />
                                    </div>
                                    <div className="w-full md:w-40">
                                        <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5 ml-1">Custo Unitário (R$)</label>
                                        <Input 
                                            type="number" 
                                            min="0" 
                                            step="0.0001" 
                                            value={currentItemPrice} 
                                            onChange={e => setCurrentItemPrice(Number(e.target.value))} 
                                            onKeyDown={handleKeyDown}
                                            className="!mb-0 bg-white border-apple-separator/50 focus:ring-apple-blue/40 shadow-sm h-11 text-right font-semibold" 
                                        />
                                    </div>
                                    <Button 
                                        type="button" 
                                        onClick={handleAddItem} 
                                        disabled={!currentItemId || availableProducts.length === 0} 
                                        className={`h-11 px-8 font-semibold shadow-sm transition-all active:scale-95 whitespace-nowrap flex-shrink-0 flex items-center justify-center ${
                                            !currentItemId ? 'bg-gray-50 text-gray-500 border-apple-separator/50 cursor-not-allowed' : 'bg-primary-600 text-white hover:bg-primary-700 border-transparent'
                                        }`}
                                    >
                                        Adicionar Item
                                    </Button>
                                </div>
                            </div>

                            {/* Lista de Itens */}
                            <div className="border border-apple-separator/50 rounded-xl min-h-[250px] max-h-[450px] overflow-y-auto bg-apple-bg/50/30 custom-scrollbar">
                                <PaginatedEntryItemsTable 
                                    items={items} 
                                    onRemove={handleRemoveItem} 
                                    itemsPerPage={10}
                                />
                                {items.length === 0 && (
                                    <div className="flex flex-col items-center justify-center p-16 bg-white/50">
                                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4 text-gray-500">
                                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                                            </svg>
                                        </div>
                                        <p className="text-gray-500 font-bold text-[13px] uppercase tracking-wider text-center">Nenhum item adicionado à nota ainda.</p>
                                        <p className="text-gray-500 text-[12px] mt-1">Selecione um produto acima para começar.</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Resumo Financeiro */}
                        <div className="border-t border-apple-separator/30 bg-gradient-to-br from-slate-50 to-gray-100 rounded-b-xl p-5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                {/* Subtotal */}
                                <div className="bg-white border border-apple-separator/50 rounded-xl p-4 flex flex-col shadow-sm">
                                    <span className="text-[12px] font-bold uppercase tracking-wider text-gray-500 mb-1">Subtotal Itens</span>
                                    <span className="text-xl font-semibold text-gray-900 tracking-tight">
                                        {subtotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                    </span>
                                    <span className="text-[12px] text-gray-500 mt-1">{items.length} produto(s) adicionado(s)</span>
                                </div>
                                {/* Desconto */}
                                <div className="bg-white border border-apple-separator/50 rounded-xl p-4 flex flex-col shadow-sm group hover:border-amber-300 transition-colors">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 mb-2 ml-1">Desconto / Ajuste</span>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500 text-[12px] font-bold">R$</div>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="w-full pl-9 pr-3 py-2 bg-apple-bg/50 border border-transparent focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-100 rounded-xl text-right font-semibold text-gray-900 transition-all outline-none"
                                            value={discount}
                                            onChange={e => setDiscount(parseFloat(e.target.value) || 0)}
                                            disabled={isSaving}
                                        />
                                    </div>
                                    {discount > 0 && <span className="text-[10px] text-amber-500 font-bold mt-1.5 text-right italic">-{discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} aplicado</span>}
                                </div>
                                {/* Frete */}
                                <div className="bg-white border border-apple-separator/50 rounded-xl p-4 flex flex-col shadow-sm group hover:border-blue-300 transition-colors">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 mb-2 ml-1">Frete / Entrega</span>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500 text-[12px] font-bold">R$</div>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="w-full pl-9 pr-3 py-2 bg-apple-bg/50 border border-transparent focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-100 rounded-xl text-right font-semibold text-gray-900 transition-all outline-none"
                                            value={freight}
                                            onChange={e => setFreight(parseFloat(e.target.value) || 0)}
                                            disabled={isSaving}
                                        />
                                    </div>
                                    {freight > 0 && <span className="text-[10px] text-blue-500 font-bold mt-1.5 text-right italic">+{freight.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} somado</span>}
                                </div>
                                {/* Total Final */}
                                <div className="bg-primary-900 rounded-xl p-4 flex flex-col shadow-sm">
                                    <span className="text-[12px] font-bold uppercase tracking-wider text-primary-300 mb-1">Total Final da Nota</span>
                                    <span className="text-2xl font-semibold text-white tracking-tight">
                                        {totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                    </span>
                                    {(discount > 0 || freight > 0) && (
                                        <span className="text-[12px] text-primary-300 mt-1">
                                            {discount > 0 && <span>desc. {discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} </span>}
                                            {freight > 0 && <span>frete {freight.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div className="flex justify-end space-x-4 mt-10 pt-6 border-t border-apple-separator/30">
                    <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving} className="px-8 py-3 text-[13px] font-bold shadow-sm rounded-xl !bg-slate-100 !text-gray-600 hover:!bg-slate-200 border-0">Cancelar</Button>
                    <Button type="submit" disabled={isSaving} className="px-10 py-3 text-base font-semibold shadow-sm rounded-xl active:scale-95 transition-transform">{isSaving ? 'Salvando...' : 'Confirmar e Salvar Entrada'}</Button>
                </div>
            </form>
            <BulkAddModal
                isOpen={isBulkAddModalOpen}
                onClose={() => setIsBulkAddModalOpen(false)}
                availableProducts={availableProducts}
                onAddItems={handleBulkAddItems}
            />
        </div>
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
                <p className="text-gray-900">Tem certeza que deseja excluir o registro da nota fiscal <strong>#{entry.invoiceNumber}</strong>?</p>
                <p className="text-[13px] text-apple-orange bg-apple-orange/10 p-3 rounded-md">
                    <strong>Atenção:</strong> Esta ação é irreversível e <strong>NÃO</strong> reverterá as alterações de estoque. Se necessário, ajuste o estoque manualmente na tela de produtos.
                </p>
                <div className="p-3 bg-gray-50 border border-apple-separator/50 rounded-md">
                    <p className="text-[13px] font-medium text-gray-900">Para confirmar, digite o número da nota fiscal abaixo:</p>
                </div>
                <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={entry.invoiceNumber} disabled={isDeleting} />
                {error && <p className="text-[13px] text-apple-red font-semibold">{error}</p>}
                <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting} className="!bg-slate-100 !text-gray-600 hover:!bg-slate-200 border-0 font-bold rounded-xl px-6">Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== entry.invoiceNumber.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Eu entendo, excluir este registro'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

// --- Módulo de Importação Digital: Revisão em página cheia ---
// Antes era um modal (max-w-5xl) com os itens empilhados em cards flex —
// ficava apertado e o nome do produto cortava. Como página cheia, cada
// coluna (código, nome, qtd, preço, ação, vínculo) tem espaço fixo e
// previsível numa tabela, o que escala bem mesmo com muitos itens na NF-e.
interface XmlImportReviewPageProps {
    importData: any;
    categories: Category[];
    allProducts: Product[];
    onFinalize: (finalData: any) => Promise<void>;
    onCancel: () => void;
}

const XmlImportReviewPage: React.FC<XmlImportReviewPageProps> = ({ importData, categories, allProducts, onFinalize, onCancel }) => {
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

    const unmatchedCount = localItems.filter(i => i.status === 'unmatched').length;

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Barra superior fixa: sempre visível mesmo rolando uma NF-e longa */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sticky top-0 z-10 bg-apple-bg/95 backdrop-blur py-2 -mx-1 px-1">
                <div>
                    <Button variant="secondary" onClick={onCancel} disabled={isSaving} className="flex items-center px-3 py-2 mb-2">
                        <ArrowLeftIcon />
                        Cancelar Importação
                    </Button>
                    <h1 className="text-[20px] font-semibold text-gray-900">Revisão da Importação — NF #{importData.invoice.number}</h1>
                    <p className="text-[13px] text-gray-600 mt-0.5">
                        {importData.items.length} item(ns) na nota{unmatchedCount > 0 ? ` · ${unmatchedCount} sem correspondência no catálogo` : ''}
                    </p>
                </div>
                <Button
                    onClick={handleConfirm}
                    disabled={!isReady || isSaving}
                    className="gradient-indigo !text-white px-8 self-start sm:self-auto"
                >
                    {isSaving ? 'Processando...' : 'Finalizar e Salvar Entrada'}
                </Button>
            </div>

            {/* Cabeçalho de Status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-xl border ${supplierData?.status === 'matched' ? 'bg-apple-green/10 border-green-100' : 'bg-orange-50 border-orange-100'}`}>
                    <h4 className="text-[12px] font-bold uppercase tracking-wider text-gray-600 mb-2">Fornecedor</h4>
                    <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${supplierData?.status === 'matched' ? 'bg-apple-green/100' : 'bg-orange-500'}`}></div>
                        <span className="font-bold text-gray-900">{supplierData?.info.name}</span>
                    </div>
                    <p className="text-[12px] text-gray-600 mt-1">
                        {supplierData?.status === 'matched' ? '✓ Fornecedor já cadastrado' : '⚠ Novo fornecedor será criado'}
                    </p>
                </div>
                <div className="p-4 rounded-xl border bg-apple-blue/10 border-blue-100">
                    <h4 className="text-[12px] font-bold uppercase tracking-wider text-gray-600 mb-2">Resumo da Nota</h4>
                    <div className="flex justify-between items-center">
                        <span className="text-[13px] font-medium text-gray-900">Data de Emissão:</span>
                        <span className="text-[13px] font-bold text-gray-900">{new Date(importData.invoice.issueDate).toLocaleDateString('pt-BR')}</span>
                    </div>
                    <div className="flex justify-between items-center mt-1">
                        <span className="text-[13px] font-medium text-gray-900">Total de Itens:</span>
                        <span className="text-[13px] font-bold text-gray-900">{importData.items.length}</span>
                    </div>
                </div>
            </div>

            {/* Lista de Itens com Inconsistências — tabela em vez de cards
                empilhados: cada coluna tem espaço fixo, então o nome do
                produto nunca disputa espaço com os controles de ação. */}
            <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b flex items-center gap-2">
                    <PackageIcon />
                    <h3 className="font-bold text-gray-900">Conferência de Produtos</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-apple-separator/50">
                        <thead className="bg-apple-bg/50">
                            <tr>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Código</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider min-w-[240px]">Produto (NF-e)</th>
                                <th className="px-4 py-3 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Qtd</th>
                                <th className="px-4 py-3 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Preço Unit.</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Ação</th>
                                <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider min-w-[240px]">Vínculo</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-apple-separator/30">
                            {localItems.map((item, idx) => (
                                <tr key={idx} className={item.status === 'unmatched' ? 'bg-amber-50/40' : 'bg-white'}>
                                    <td className="px-4 py-3 text-[12px] font-mono text-gray-500 align-top whitespace-nowrap">#{item.xmlData.xmlCode}</td>
                                    <td className="px-4 py-3 align-top">
                                        <p className="font-semibold text-gray-900 text-[14px]">{item.xmlData.name}</p>
                                        {item.status === 'unmatched' && (
                                            <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-700 uppercase">Sem correspondência</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-right text-[13px] text-gray-900 align-top whitespace-nowrap">{item.xmlData.quantity}</td>
                                    <td className="px-4 py-3 text-right text-[13px] text-gray-900 align-top whitespace-nowrap">{item.xmlData.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                                    <td className="px-4 py-3 align-top">
                                        <div className="flex bg-gray-50 p-1 rounded-xl w-fit">
                                            <button
                                                onClick={() => handleItemActionChange(idx, 'use_existing')}
                                                className={`px-3 py-1 text-[12px] font-bold rounded-md transition-all whitespace-nowrap ${item.action === 'use_existing' ? 'bg-white text-primary-600 shadow-sm' : 'text-gray-600'}`}
                                            >
                                                Vincular Existente
                                            </button>
                                            <button
                                                onClick={() => handleItemActionChange(idx, 'create_new')}
                                                className={`px-3 py-1 text-[12px] font-bold rounded-md transition-all whitespace-nowrap ${item.action === 'create_new' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-600'}`}
                                            >
                                                Novo Produto
                                            </button>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 align-top">
                                        {item.action === 'use_existing' ? (
                                            <SearchableSelect
                                                value={item.selectedProductId}
                                                onChange={(v) => handleProductChange(idx, v)}
                                                options={[...allProducts].sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ value: p.id, label: p.name }))}
                                                placeholder="Selecione um produto..."
                                                emptyText="Nenhum produto encontrado."
                                                className="min-w-[220px]"
                                            />
                                        ) : (
                                            <SearchableSelect
                                                value={item.newProductCategory}
                                                onChange={(v) => handleCategoryChange(idx, v)}
                                                options={[...categories].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ value: c.id, label: c.name }))}
                                                placeholder="Selecione uma categoria..."
                                                emptyText="Nenhuma categoria encontrada."
                                                className="min-w-[220px]"
                                            />
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Barra de ação repetida no rodapé, para NF-e com muitos itens */}
            <div className="flex justify-end gap-3 pt-2 pb-6">
                <Button variant="secondary" onClick={onCancel} disabled={isSaving}>
                    Cancelar Importação
                </Button>
                <Button
                    onClick={handleConfirm}
                    disabled={!isReady || isSaving}
                    className="gradient-indigo !text-white px-8"
                >
                    {isSaving ? 'Processando...' : 'Finalizar e Salvar Entrada'}
                </Button>
            </div>
        </div>
    );
};

type ViewMode = 'list' | 'form';


const ProductEntries: React.FC = () => {
    const { productEntries, products, categories, suppliers, orders, sectors, addProductEntry, updateProductEntry, deleteProductEntry } = useData();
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
            alert('Erro ao processar XML: ' + error.message);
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
                alert('Nota fiscal processada e entrada de produto(s) finalizada com sucesso.');
                setShowImportModal(false);
                setImportData(null);
                // O contexto já deve atualizar a lista via useData, mas se não, poderíamos dar um reload
            }
        } catch (error: any) {
            alert('Erro ao finalizar importação: ' + error.message);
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
                alert('Já existe uma nota fiscal com este número para o fornecedor selecionado.');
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

    const filteredEntries = useMemo(() => {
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
    }, [sortedEntries, searchTerm, startDate, endDate, filterSupplierId, suppliers]);

    const [currentPage, setCurrentPage] = useState(1);
    const ENTRIES_PER_PAGE = 10;
    const totalPages = Math.ceil(filteredEntries.length / ENTRIES_PER_PAGE);
    const paginatedEntries = filteredEntries.slice((currentPage - 1) * ENTRIES_PER_PAGE, currentPage * ENTRIES_PER_PAGE);
    if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(1);
    }

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, startDate, endDate, filterSupplierId]);

    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
        setFilterSupplierId('');
    };

    // Revisão da importação de XML também é tela cheia (mais espaço que um
    // modal para conferir/corrigir muitos itens de uma NF-e).
    if (showImportModal && importData) {
        return (
            <XmlImportReviewPage
                importData={importData}
                categories={categories}
                allProducts={products}
                onFinalize={handleFinalizeImport}
                onCancel={() => { setShowImportModal(false); setImportData(null); }}
            />
        );
    }

    // Renderização do Formulário em Modo Tela Cheia
    if (viewMode === 'form') {
        return (
            <div className="space-y-4 animate-fade-in">
                <div className="flex items-center space-x-2 mb-4">
                     <Button variant="secondary" onClick={closeForm} className="flex items-center px-3 py-2">
                        <ArrowLeftIcon />
                        Voltar para Lista
                    </Button>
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
            {/* Header Card */}
            <Card className="overflow-hidden border-0 shadow-xl rounded-3xl">
                <div className="bg-white px-8 py-7 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                        <div className="gradient-indigo rounded-2xl p-3 shadow-lg text-white">
                            <PackageIcon />
                        </div>
                        <div>
                            <h1 className="text-3xl font-black text-gray-900 tracking-tight leading-none">Entradas de Materiais</h1>
                            <p className="text-slate-400 text-[13px] font-bold uppercase tracking-wider mt-2 flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                {filteredEntries.length} {filteredEntries.length === 1 ? 'registro' : 'registros'}
                                {hasActiveFilters && <span className="ml-2 text-indigo-600">com filtros ativos</span>}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleImportXML}
                            accept=".xml"
                            className="hidden"
                        />
                        <Button 
                            onClick={() => fileInputRef.current?.click()} 
                            disabled={isImporting}
                            className="w-full sm:w-auto bg-orange-100 !text-orange-700 hover:bg-orange-200 border-0 rounded-2xl px-8 py-6 transform transition-all active:scale-95 shadow-sm"
                        >
                            <div className="flex flex-col items-center">
                                <span className="text-[10px] font-black opacity-70 uppercase tracking-tighter">
                                    {isImporting ? 'Processando...' : 'Importação Digital'}
                                </span>
                                <span className="text-[13px] font-black italic flex items-center gap-2">
                                    {isImporting ? (
                                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-slate-400 border-t-slate-800"></div>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                                        </svg>
                                    )}
                                    IMPORTAR XML
                                </span>
                            </div>
                        </Button>

                        <Button onClick={openAddForm} className="w-full sm:w-auto gradient-indigo !text-white shadow-lg hover:shadow-indigo-200/50 border-0 rounded-2xl px-8 py-6 transform transition-all active:scale-95">
                            <div className="flex flex-col items-center">
                                <span className="text-[10px] font-black opacity-70 uppercase tracking-tighter">Registrar Nova</span>
                                <span className="text-[13px] font-black italic">ENTRADA MANUAL</span>
                            </div>
                        </Button>
                    </div>
                </div>

                {/* Área de Filtros */}
                <div className="p-4 bg-apple-bg/50 border-b border-apple-separator/30">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-gray-600">
                            <FilterIcon />
                            Filtros de Busca
                            {hasActiveFilters && (
                                <span className="bg-apple-blue/10 text-apple-blue text-[12px] font-bold px-2 py-0.5 rounded-full">
                                    {[searchTerm, filterSupplierId, startDate, endDate].filter(Boolean).length} ativo(s)
                                </span>
                            )}
                        </div>
                        {hasActiveFilters && (
                            <button onClick={clearFilters} className="flex items-center gap-1 text-[12px] text-apple-red hover:text-red-700 font-semibold transition-colors">
                                <XMarkIcon /> Limpar tudo
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <Input
                            label="Pesquisar"
                            placeholder="Buscar por nota ou fornecedor..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="bg-white"
                            icon={<SearchIcon />}
                        />
                        <SearchableSelect
                            label="Fornecedor"
                            value={filterSupplierId}
                            onChange={setFilterSupplierId}
                            options={[
                                { value: '', label: 'Todos os Fornecedores' },
                                ...[...suppliers].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: s.name })),
                            ]}
                            className="bg-white"
                            emptyText="Nenhum fornecedor encontrado."
                        />
                        <Input
                            type="date"
                            label="Data Inicial"
                            value={startDate}
                            onChange={e => setStartDate(e.target.value)}
                            className="bg-white"
                        />
                        <Input
                            type="date"
                            label="Data Final"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            className="bg-white"
                        />
                    </div>
                </div>
            </Card>
            
            {/* Desktop Table View */}
            <div className="hidden md:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="bg-primary-900/5 border-b border-apple-separator/50">
                                    <th scope="col" className="w-12 px-4 py-3"></th>
                                    <th scope="col" className="px-4 py-3 text-left text-[12px] font-bold text-gray-600 uppercase tracking-wider">Nota Fiscal</th>
                                    <th scope="col" className="px-4 py-3 text-left text-[12px] font-bold text-gray-600 uppercase tracking-wider">Fornecedor</th>
                                    <th scope="col" className="px-4 py-3 text-left text-[12px] font-bold text-gray-600 uppercase tracking-wider">Data Emissão</th>
                                    <th scope="col" className="px-4 py-3 text-center text-[12px] font-bold text-gray-600 uppercase tracking-wider">Itens / Qtd.</th>
                                    <th scope="col" className="px-4 py-3 text-right text-[12px] font-bold text-gray-600 uppercase tracking-wider">Valor Total</th>
                                    <th scope="col" className="px-4 py-3 text-right text-[12px] font-bold text-gray-600 uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-apple-separator/30">
                                {paginatedEntries.map((entry, idx) => {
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
                                            isExpanded ? 'bg-apple-blue/10' : idx % 2 === 0 ? 'bg-white hover:bg-gray-50' : 'bg-apple-bg/50/60 hover:bg-slate-100'
                                        }`}>
                                            <td className="px-4 py-4 text-center">
                                                <button
                                                    onClick={() => toggleExpandEntry(entry.id)}
                                                    className={`p-1.5 rounded-xl transition-colors ${
                                                        isExpanded ? 'bg-apple-blue/10 text-apple-blue' : 'text-gray-500 hover:bg-gray-200 hover:text-gray-600'
                                                    }`}
                                                    title={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'}
                                                >
                                                    <ChevronDownIcon isOpen={isExpanded} />
                                                </button>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="text-[13px] font-bold text-gray-900">#{entry.invoiceNumber}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-primary-400 flex-shrink-0"></span>
                                                    <span className="text-[13px] text-gray-900 font-medium">{getSupplierName(entry.supplierId)}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-[13px] text-gray-600">
                                                {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                            </td>
                                            <td className="px-4 py-4 text-center">
                                                <span className="inline-flex flex-col items-center">
                                                    <span className="text-[13px] font-semibold text-gray-900">{totalQty.toLocaleString('pt-BR')}</span>
                                                    <span className="text-[12px] text-gray-500">{distinctProducts} produto{distinctProducts !== 1 ? 's' : ''}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-right">
                                                <span className={`inline-block px-3 py-1 rounded-xl text-[13px] font-bold ${
                                                    displayTotal >= 1000
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : displayTotal >= 100
                                                        ? 'bg-apple-blue/10 text-apple-blue'
                                                        : 'bg-gray-50 text-gray-900'
                                                }`}>
                                                    {displayTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => openEditForm(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-gray-600 bg-white border border-apple-separator/50 rounded-xl hover:border-primary-300 hover:text-apple-blue transition-colors shadow-sm"
                                                    >
                                                        <EditIcon /> Editar
                                                    </button>
                                                    <button
                                                        onClick={() => setDeletingEntry(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-apple-red bg-white border border-apple-red/20 rounded-xl hover:bg-apple-red/10 transition-colors shadow-sm"
                                                    >
                                                        <TrashIcon className="h-4 w-4" /> Excluir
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
                                                            <div className="bg-white rounded-xl shadow-sm border border-apple-separator/30 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-apple-separator/30 bg-apple-bg/50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-apple-blue/100"></span>
                                                                    <h4 className="font-bold text-gray-900 text-[13px]">Itens desta Nota Fiscal</h4>
                                                                    <span className="ml-auto text-[12px] text-gray-600 bg-gray-50 px-2 py-0.5 rounded-full">{entry.items.length} produto(s)</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={8} />
                                                                </div>
                                                                {(entry.discount > 0 || entry.freight > 0) && (
                                                                    <div className="bg-apple-bg/30 px-4 py-3 border-t border-apple-separator/30 flex justify-end items-center gap-6">
                                                                        {entry.freight > 0 && (
                                                                            <div className="flex flex-col items-end">
                                                                                <span className="text-[10px] uppercase font-bold text-blue-600 tracking-tight">Frete (+)</span>
                                                                                <span className="text-[13px] font-semibold text-gray-900">{entry.freight.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                                                                            </div>
                                                                        )}
                                                                        {entry.discount > 0 && (
                                                                            <div className="flex flex-col items-end">
                                                                                <span className="text-[10px] uppercase font-bold text-amber-600 tracking-tight">Desconto (-)</span>
                                                                                <span className="text-[13px] font-semibold text-gray-900">{entry.discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                                                                            </div>
                                                                        )}
                                                                        <div className="flex flex-col items-end border-l pl-6 border-apple-separator/50">
                                                                            <span className="text-[10px] uppercase font-bold text-gray-500 tracking-tight">Total Final</span>
                                                                            <span className="text-[15px] font-bold text-gray-900">{displayTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Pedidos Associados */}
                                                            <div className="bg-white rounded-xl shadow-sm border border-apple-separator/30 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-apple-separator/30 bg-apple-bg/50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                                                    <h4 className="font-bold text-gray-900 text-[13px]">Pedidos Associados</h4>
                                                                    <span className="ml-auto text-[12px] text-gray-600 bg-gray-50 px-2 py-0.5 rounded-full">{associatedOrders.length} pedido(s)</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    {associatedOrders.length > 0 ? (
                                                                        <ul className="space-y-2 max-h-56 overflow-y-auto">
                                                                            {associatedOrders.map(order => (
                                                                                <li key={order.id} className="text-[13px] text-gray-900 px-3 py-2 bg-amber-50 rounded-xl border border-amber-100 flex items-center gap-2">
                                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                                                                                    <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                                                    <span className="ml-auto text-[12px] text-gray-500">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                                                </li>
                                                                            ))}
                                                                        </ul>
                                                                    ) : (
                                                                        <p className="text-[13px] text-gray-500 italic py-4 text-center">Nenhum pedido associado encontrado.</p>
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
                                {filteredEntries.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-4 text-center text-[13px] text-gray-600">
                                            Nenhuma entrada encontrada para os filtros selecionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
            
            {/* Mobile Card View */}
            <div className="md:hidden space-y-3">
                {filteredEntries.length > 0 ? paginatedEntries.map(entry => {
                    const isExpanded = expandedEntryId === entry.id;
                    const associatedOrders = isExpanded ? getAssociatedOrders(entry) : [];
                    const displayTotal = entry.totalValue !== undefined
                        ? entry.totalValue
                        : entry.items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
                    const totalQty = entry.items.reduce((acc, item) => acc + item.quantity, 0);

                    return (
                        <Card key={entry.id} className="overflow-hidden">
                            {/* Card Header */}
                            <div className="p-4">
                                <div className="flex justify-between items-start gap-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-base text-gray-900">NF #{entry.invoiceNumber}</span>
                                            <span className={`text-[12px] font-bold px-2 py-0.5 rounded-full ${
                                                displayTotal >= 1000 ? 'bg-emerald-100 text-emerald-700' :
                                                displayTotal >= 100 ? 'bg-blue-100 text-apple-blue' : 'bg-gray-50 text-gray-600'
                                            }`}>
                                                {displayTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </span>
                                        </div>
                                        <p className="text-[13px] text-gray-600 mt-1 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-primary-400 inline-block"></span>
                                            {getSupplierName(entry.supplierId)}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => toggleExpandEntry(entry.id)}
                                        className={`p-1.5 rounded-xl flex-shrink-0 transition-colors ${
                                            isExpanded ? 'bg-apple-blue/10 text-apple-blue' : 'text-gray-500 bg-gray-50 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ChevronDownIcon isOpen={isExpanded} />
                                    </button>
                                </div>
                                <div className="mt-3 flex items-center gap-4 text-[12px] text-gray-600">
                                    <span>📅 {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span>📦 {totalQty} unid. / {entry.items.length} produto(s)</span>
                                </div>
                                <div className="mt-3 pt-3 border-t border-apple-separator/30 flex justify-end gap-2">
                                    <button
                                        onClick={() => openEditForm(entry)}
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-gray-600 bg-white border border-apple-separator/50 rounded-xl hover:border-primary-300 hover:text-apple-blue transition-colors"
                                    >
                                        <EditIcon /> Editar
                                    </button>
                                    <button
                                        onClick={() => setDeletingEntry(entry)}
                                        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold text-apple-red bg-white border border-apple-red/20 rounded-xl hover:bg-apple-red/10 transition-colors"
                                    >
                                        <TrashIcon className="h-4 w-4" /> Excluir
                                    </button>
                                </div>
                            </div>
                            {isExpanded && (
                                <div className="bg-gradient-to-br from-primary-50 to-slate-50 border-t border-primary-100 p-4 border-l-4 border-l-primary-400 flex flex-col gap-3">
                                    <div className="bg-white rounded-xl shadow-sm border border-apple-separator/30 overflow-hidden">
                                        <div className="px-3 py-2 bg-apple-bg/50 border-b border-apple-separator/30 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-apple-blue/100"></span>
                                            <h4 className="font-bold text-gray-900 text-[12px]">Itens da Nota</h4>
                                            <span className="ml-auto text-[12px] text-gray-500">{entry.items.length} produto(s)</span>
                                        </div>
                                        <div className="p-2">
                                            <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={5} />
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl shadow-sm border border-apple-separator/30 overflow-hidden">
                                        <div className="px-3 py-2 bg-apple-bg/50 border-b border-apple-separator/30 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                            <h4 className="font-bold text-gray-900 text-[12px]">Pedidos Associados</h4>
                                            <span className="ml-auto text-[12px] text-gray-500">{associatedOrders.length}</span>
                                        </div>
                                        <div className="p-2">
                                            {associatedOrders.length > 0 ? (
                                                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                                                    {associatedOrders.map(order => (
                                                        <li key={order.id} className="text-[12px] text-gray-900 px-2 py-1.5 bg-amber-50 rounded-xl border border-amber-100 flex justify-between">
                                                            <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                            <span className="text-gray-500">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-[12px] text-gray-500 italic py-3 text-center">Nenhum pedido associado.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>
                    );
                }) : (
                    <Card className="p-6 text-center text-gray-500">
                        <p className="font-medium">Nenhuma entrada encontrada para os filtros selecionados.</p>
                    </Card>
                )}
            </div>

            <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                itemsPerPage={ENTRIES_PER_PAGE}
                totalItems={filteredEntries.length}
            />

            <DeleteEntryConfirmationModal
                entry={deletingEntry}
                onClose={() => setDeletingEntry(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
};


export default ProductEntries;
