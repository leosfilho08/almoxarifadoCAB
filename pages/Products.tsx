
import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, Product, Category, ProductEntry, Supplier } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { UNITS_OF_MEASURE } from '../constants';
import toast from 'react-hot-toast';

const ProductForm: React.FC<{ product?: Product; categories: Category[]; onSave: (product: any) => Promise<void>; onCancel: () => void; }> = ({ product, categories, onSave, onCancel }) => {
    const [name, setName] = useState(product?.name || '');
    const [description, setDescription] = useState(product?.description || '');
    const [categoryName, setCategoryName] = useState(product?.category?.name || '');
    const [quantity, setQuantity] = useState(product?.quantity || 0);
    const [unit, setUnit] = useState(product?.unit || 'Unidade');
    const [price, setPrice] = useState(product?.price || 0);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const selectedCategory = categories.find(c => c.name === categoryName);
        if (!selectedCategory) {
            toast.error('Por favor, selecione uma categoria válida.');
            return;
        }
        setIsSaving(true);
        try {
            // Quantidade só é enviada na criação (estoque inicial). Em edições,
            // o campo é só leitura: o estoque real muda exclusivamente por
            // entradas de NF-e, pedidos autorizados ou devoluções, para que o
            // Kardex e os relatórios de inventário continuem rastreáveis.
            const productData = product
                ? { name, description, category: selectedCategory.id, unit, price }
                : { name, description, category: selectedCategory.id, quantity, unit, price };
            await onSave(product ? { ...product, ...productData } : productData);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Informações Básicas</p>
                <Input label="Nome do Produto" placeholder="Ex: Papel A4 75g" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} />
                <Input label="Descrição" placeholder="Ex: Pacote com 500 folhas..." value={description} onChange={e => setDescription(e.target.value)} required disabled={isSaving} />
                <SearchableSelect
                    label="Categoria"
                    value={categoryName}
                    onChange={setCategoryName}
                    options={[...categories].sort((a, b) => a.name.localeCompare(b.name)).map(cat => ({ value: cat.name, label: cat.name }))}
                    placeholder="Selecione uma categoria"
                    disabled={isSaving}
                    emptyText="Nenhuma categoria encontrada."
                />
            </div>

            <div className="space-y-4 pt-2">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Estoque & Valores</p>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                        <Input
                            label={product ? 'Quantidade em Estoque' : 'Quantidade Inicial'}
                            type="number"
                            value={quantity}
                            onChange={e => setQuantity(parseFloat(e.target.value) || 0)}
                            required
                            min="0"
                            step="any"
                            disabled={isSaving || !!product}
                        />
                        {product && (
                            <p className="text-[11px] text-gray-500 mt-1">Ajustado automaticamente por Entradas, Pedidos e Devoluções.</p>
                        )}
                    </div>
                    <Select label="Unidade" value={unit} onChange={e => setUnit(e.target.value)} required disabled={isSaving}>
                        {UNITS_OF_MEASURE.map(uom => <option key={uom} value={uom}>{uom}</option>)}
                    </Select>
                    <div className="col-span-2 lg:col-span-1">
                        <Input label="Preço Unitário (R$)" type="number" value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} required min="0" step="0.0001" disabled={isSaving} />
                    </div>
                </div>
            </div>

            <div className="flex justify-end items-center gap-3 pt-4 border-t border-apple-separator/50">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>
                    {isSaving ? 'Salvando...' : 'Salvar Produto'}
                </Button>
            </div>
        </form>
    );
};

const CategoryManagerModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    categories: Category[];
    addCategory: (category: { name: string }) => Promise<void>;
    updateCategory: (category: Category) => Promise<void>;
    deleteCategory: (categoryId: string) => Promise<void>;
}> = ({ isOpen, onClose, categories, addCategory, updateCategory, deleteCategory }) => {
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingCategory, setEditingCategory] = useState<{ id: string, name: string } | null>(null);

    const handleAddCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newCategoryName.trim()) {
            await addCategory({ name: newCategoryName.trim() });
            setNewCategoryName('');
        }
    };

    const handleUpdateCategory = async () => {
        if (editingCategory && editingCategory.name.trim()) {
            await updateCategory({ id: editingCategory.id, name: editingCategory.name.trim() });
            setEditingCategory(null);
        }
    };
    
    const handleDeleteCategory = async (categoryId: string) => {
        if (window.confirm('Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.')) {
            await deleteCategory(categoryId);
            toast.success('Categoria excluída!');
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gerir Categorias">
            <div className="space-y-5">
                <form onSubmit={handleAddCategory} className="flex gap-3">
                    <div className="flex-grow">
                        <Input placeholder="Nome da nova categoria..." value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} />
                    </div>
                    <Button type="submit">Adicionar</Button>
                </form>
                
                <div className="space-y-3">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Categorias Existentes</p>
                    <div className="max-h-72 overflow-y-auto custom-scrollbar">
                        <div className="space-y-1">
                            {categories.map(cat => (
                                <div key={cat.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-apple-hover transition-all group">
                                    {editingCategory?.id === cat.id ? (
                                        <div className="flex-grow flex gap-2">
                                            <Input value={editingCategory.name} onChange={e => setEditingCategory({ ...editingCategory, name: e.target.value })} autoFocus />
                                            <div className="flex gap-1">
                                                <button onClick={handleUpdateCategory} className="p-2 text-apple-green hover:bg-apple-green/10 rounded-lg transition-colors">
                                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                                </button>
                                                <button onClick={() => setEditingCategory(null)} className="p-2 text-gray-500 hover:bg-apple-hover rounded-lg transition-colors">
                                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <span className="text-[14px] text-gray-900 font-medium">{cat.name}</span>
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => setEditingCategory({ id: cat.id, name: cat.name })} className="p-1.5 text-gray-500 hover:text-apple-blue hover:bg-apple-blue/10 rounded-lg transition-all" title="Editar">
                                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                                </button>
                                                <button onClick={() => handleDeleteCategory(cat.id)} className="p-1.5 text-gray-500 hover:text-apple-red hover:bg-apple-red/10 rounded-lg transition-all" title="Excluir">
                                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

const DeleteConfirmationModal: React.FC<{
    product: Product | null;
    onClose: () => void;
    onConfirm: (productId: string) => Promise<void>;
}> = ({ product, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (product) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [product]);

    if (!product) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== product.name.toLowerCase()) {
            setError('O nome do produto não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(product.id);
            toast.success('Produto excluído com sucesso!');
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!product} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-5">
                <div className="p-4 bg-apple-red/6 rounded-xl">
                    <p className="text-[14px] text-gray-900">
                        Tem certeza que deseja remover <span className="font-semibold text-apple-red">{product.name}</span>?
                    </p>
                    <p className="text-[13px] text-gray-600 mt-1.5">
                        Para preservar a integridade dos relatórios, produtos com histórico serão apenas <span className="font-semibold">desativados</span>.
                    </p>
                </div>
                
                <div className="space-y-2">
                    <p className="text-[13px] text-gray-600">Digite o nome do produto para confirmar:</p>
                    <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={product.name} disabled={isDeleting} />
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 bg-apple-red/8 rounded-[10px]">
                        <svg className="w-4 h-4 text-apple-red flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                        <p className="text-[13px] text-apple-red font-medium">{error}</p>
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== product.name.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Remover Produto'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

const ProductHistoryModal: React.FC<{
    product: Product | undefined;
    isOpen: boolean;
    onClose: () => void;
    productEntries: ProductEntry[];
    suppliers: Supplier[];
}> = ({ product, isOpen, onClose, productEntries, suppliers }) => {
    
    const history = useMemo(() => {
        if (!product || !productEntries) return [];
        
        return productEntries
            .filter(entry => entry.items && entry.items.some(item => item.productId?.id === product.id))
            .map(entry => {
                const item = entry.items.find(i => i.productId?.id === product.id);
                const supplierIdValue = typeof entry.supplierId === 'object' ? entry.supplierId?.id : entry.supplierId;
                const supplierName = suppliers.find(s => s.id === supplierIdValue)?.name || 'Desconhecido';
                
                return {
                    id: entry.id,
                    date: new Date(entry.issueDate),
                    invoiceNumber: entry.invoiceNumber,
                    supplierName,
                    quantity: item?.quantity || 0,
                    price: item?.price || 0,
                };
            })
            .sort((a, b) => b.date.getTime() - a.date.getTime());
    }, [product, productEntries, suppliers]);

    if (!product) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Histórico: ${product.name}`}>
            <div className="space-y-5">
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                    <div className="w-9 h-9 bg-apple-blue/10 rounded-[10px] flex items-center justify-center text-apple-blue flex-shrink-0">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                    </div>
                    <p className="text-[14px] text-gray-900">
                        Este produto possui <span className="text-apple-blue font-semibold">{history.length}</span> entradas registradas.
                    </p>
                </div>

                {history.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-apple-separator/50 max-h-[50vh] overflow-y-auto custom-scrollbar">
                        <table className="min-w-full divide-y divide-apple-separator/50">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr>
                                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Data</th>
                                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Nº Nota</th>
                                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Fornecedor</th>
                                    <th className="px-4 py-3 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Qtd.</th>
                                    <th className="px-4 py-3 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Preço Unit.</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-apple-separator/30">
                                {history.map((record) => (
                                    <tr key={record.id} className="hover:bg-apple-hover transition-colors">
                                        <td className="px-4 py-3 text-[13px] text-gray-900 whitespace-nowrap">{record.date.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</td>
                                        <td className="px-4 py-3 text-[13px] font-medium text-apple-blue whitespace-nowrap">#{record.invoiceNumber}</td>
                                        <td className="px-4 py-3 text-[13px] text-gray-600 truncate max-w-[150px]" title={record.supplierName}>{record.supplierName}</td>
                                        <td className="px-4 py-3 text-[13px] text-gray-900 font-medium text-right">{record.quantity}</td>
                                        <td className="px-4 py-3 text-[13px] text-apple-blue font-medium text-right">{record.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="text-center py-10 bg-gray-50 rounded-xl">
                        <p className="text-gray-500 text-[14px]">Nenhum registro de entrada encontrado.</p>
                    </div>
                )}

                <div className="flex justify-end pt-2">
                    <Button variant="secondary" onClick={onClose}>Fechar</Button>
                </div>
            </div>
        </Modal>
    );
};

const SearchIcon = () => (
    <svg className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);

const Products: React.FC = () => {
    const { user } = useAuth();
    const { products, categories, productEntries, suppliers, productPriceStats, addProduct, updateProduct, deleteProduct, addCategory, updateCategory, deleteCategory } = useData();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [stockFilter, setStockFilter] = useState<'all' | 'in-stock' | 'out-of-stock'>('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | undefined>(undefined);
    const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
    const [historyProduct, setHistoryProduct] = useState<Product | undefined>(undefined);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

    const filteredAndGroupedProducts = useMemo(() => {
        const filtered = products.filter(p => {
            const isActive = (p as any).isActive !== false;
            const matchesCategory = selectedCategory === 'all' || p.category?.name === selectedCategory;
            const lowercasedSearch = searchTerm.toLowerCase();
            const matchesSearch = p.name.toLowerCase().includes(lowercasedSearch) ||
                                  p.id.toLowerCase().includes(lowercasedSearch);
            const matchesStock = stockFilter === 'all'
                || (stockFilter === 'in-stock' && p.quantity > 0)
                || (stockFilter === 'out-of-stock' && p.quantity <= 0);

            return isActive && matchesCategory && matchesSearch && matchesStock;
        });

        return filtered.reduce((acc, product) => {
            const category = product.category?.name || 'Sem Categoria';
            if (!acc[category]) {
                acc[category] = [];
            }
            acc[category].push(product);
            return acc;
        }, {} as Record<string, Product[]>);
    }, [products, searchTerm, selectedCategory, stockFilter]);
    
    const { totalStockValue, grandTotalValue } = useMemo(() => {
        let filteredTotal = 0;
        let grandTotal = 0;

        Object.values(filteredAndGroupedProducts)
            .flat()
            .forEach((product: Product) => {
                const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                filteredTotal += avgPrice * product.quantity;
            });

        products
            .filter(p => (p as any).isActive !== false)
            .forEach((product: Product) => {
                const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                grandTotal += avgPrice * product.quantity;
            });

        return { 
            totalStockValue: roundToTwo(filteredTotal), 
            grandTotalValue: roundToTwo(grandTotal) 
        };
    }, [filteredAndGroupedProducts, products, productPriceStats]);

    function roundToTwo(num: number) {
        return +(Math.round(Number(num + "e+2")) + "e-2");
    }

    const displayedCategories = Object.keys(filteredAndGroupedProducts).sort();

    const handleSave = async (productData: any) => {
        if ('id' in productData) {
            await updateProduct(productData);
        } else {
            await addProduct(productData);
        }
        setIsModalOpen(false);
        setEditingProduct(undefined);
    };
    
    const handleConfirmDelete = async (productId: string) => {
        await deleteProduct(productId);
    };

    const openAddModal = () => {
        setEditingProduct(undefined);
        setIsModalOpen(true);
    };

    const openEditModal = (product: Product) => {
        setEditingProduct(product);
        setIsModalOpen(true);
    };

    const openHistoryModal = (product: Product) => {
        setHistoryProduct(product);
        setIsHistoryModalOpen(true);
    };
    
    const allCategoriesForFilter = useMemo(() => ['all', ...categories.map(c => c.name)], [categories]);

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Produtos em Estoque</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Gerencie seu inventário com precisão e clareza.</p>
                </div>
                
                {user?.role === Role.Admin && (
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="bg-white rounded-2xl px-5 py-3 shadow-sm">
                            <p className="text-[11px] text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                                {selectedCategory === 'all' && !searchTerm && stockFilter === 'all' ? 'Valor Total' : 'Valor Exibido'}
                            </p>
                            <p className="text-[20px] font-semibold text-apple-blue tracking-tight">
                                {totalStockValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </p>
                            {(selectedCategory !== 'all' || searchTerm || stockFilter !== 'all') && (
                                <p className="text-[11px] text-gray-500 mt-0.5">
                                    Geral: {grandTotalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                            <Button onClick={openAddModal}>
                                <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                Novo Produto
                            </Button>
                            <button onClick={() => setIsCategoryModalOpen(true)} className="text-[13px] font-medium text-apple-blue hover:text-blue-600 transition-colors">Gerir Categorias</button>
                        </div>
                    </div>
                )}
            </div>

            {/* Search & Filters */}
            <Card className="p-5">
                <div className="flex flex-col md:flex-row gap-4 items-center">
                    <div className="relative flex-grow w-full md:w-auto">
                        <Input 
                            placeholder="Pesquisar por nome ou referência..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            icon={<SearchIcon />}
                        />
                    </div>
                    
                    <div className="hidden md:flex gap-1.5 overflow-x-auto pb-1 max-w-full">
                        {allCategoriesForFilter.map(cat => (
                            <button
                                key={cat}
                                onClick={() => setSelectedCategory(cat)}
                                className={`whitespace-nowrap px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-all duration-200 ${
                                    selectedCategory === cat
                                    ? 'bg-apple-blue text-white'
                                    : 'text-gray-600 hover:bg-apple-hover'
                                }`}
                            >
                                {cat === 'all' ? 'Todos' : cat}
                            </button>
                        ))}
                    </div>

                    <div className="md:hidden w-full">
                        <Select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
                            {allCategoriesForFilter.map(cat => (
                                <option key={cat} value={cat}>{cat === 'all' ? 'Todas as Categorias' : cat}</option>
                            ))}
                        </Select>
                    </div>
                </div>

                <div className="mt-4 pt-4 border-t border-apple-separator/30 flex items-center gap-3">
                    <span className="text-[12px] font-semibold text-gray-500 uppercase tracking-wider shrink-0">Estoque:</span>
                    <div className="hidden md:flex gap-1.5">
                        {([
                            { value: 'all', label: 'Todos' },
                            { value: 'in-stock', label: 'Com Estoque' },
                            { value: 'out-of-stock', label: 'Sem Estoque' },
                        ] as const).map(opt => (
                            <button
                                key={opt.value}
                                onClick={() => setStockFilter(opt.value)}
                                className={`whitespace-nowrap px-3.5 py-2 rounded-[10px] text-[13px] font-medium transition-all duration-200 ${
                                    stockFilter === opt.value
                                    ? 'bg-apple-blue text-white'
                                    : 'text-gray-600 hover:bg-apple-hover'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                    <div className="md:hidden flex-1">
                        <Select value={stockFilter} onChange={e => setStockFilter(e.target.value as typeof stockFilter)} className="!mb-0">
                            <option value="all">Todos</option>
                            <option value="in-stock">Com Estoque</option>
                            <option value="out-of-stock">Sem Estoque</option>
                        </Select>
                    </div>
                </div>
            </Card>

            {/* Products Grid */}
            <div className="space-y-10">
                {displayedCategories.length > 0 ? (
                    displayedCategories.map(category => (
                        <div key={category} className="animate-slide-up">
                            <div className="flex items-center gap-4 mb-5">
                                <h2 className="text-[17px] font-semibold text-gray-900 whitespace-nowrap">{category}</h2>
                                <div className="h-px w-full bg-apple-separator/50"></div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                {filteredAndGroupedProducts[category].map(product => {
                                    const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                                    const isLowStock = product.quantity <= 5;
                                    const isOutOffStock = product.quantity === 0;

                                    return (
                                        <Card key={product.id} className={`group flex flex-col transition-all duration-300 hover:shadow-md ${isOutOffStock ? 'opacity-70' : ''}`}>
                                            <div className="p-5 flex-grow space-y-3">
                                                <div className="flex justify-between items-start">
                                                    <div className="min-w-0">
                                                        <h3 className="font-semibold text-[15px] text-gray-900 group-hover:text-apple-blue transition-colors truncate" title={product.name}>{product.name}</h3>
                                                        <p className="text-[11px] text-gray-500 uppercase tracking-wider mt-0.5">REF: {product.id.slice(-6).toUpperCase()}</p>
                                                    </div>
                                                    {isOutOffStock ? (
                                                        <span className="px-2 py-1 rounded-md text-[10px] font-semibold bg-apple-red/10 text-apple-red uppercase flex-shrink-0">Sem Estoque</span>
                                                    ) : isLowStock && (
                                                        <span className="px-2 py-1 rounded-md text-[10px] font-semibold bg-apple-orange/10 text-apple-orange uppercase flex-shrink-0">Baixo</span>
                                                    )}
                                                </div>
                                                
                                                <p className="text-[13px] text-gray-600 line-clamp-2 min-h-[36px]">{product.description}</p>
                                                
                                                <div className="pt-3 border-t border-apple-separator/30">
                                                    <p className="text-[11px] text-gray-500 uppercase tracking-wider mb-1">Quantidade</p>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className={`text-[28px] font-semibold tracking-tight ${isOutOffStock ? 'text-apple-red' : isLowStock ? 'text-apple-orange' : 'text-gray-900'}`}>{product.quantity}</span>
                                                        <span className="text-[13px] text-gray-500">{product.unit || 'unid.'}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {user?.role === Role.Admin && (
                                                <div className="px-5 py-4 bg-apple-bg/50 border-t border-apple-separator/30 space-y-3">
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <div className="bg-white p-3 rounded-xl text-center">
                                                            <p className="text-[10px] text-gray-500 uppercase mb-0.5">Custo Médio</p>
                                                            <p className="text-[13px] font-semibold text-apple-blue">{avgPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                        <div className="bg-white p-3 rounded-xl text-center">
                                                            <p className="text-[10px] text-gray-500 uppercase mb-0.5">Total Estoque</p>
                                                            <p className="text-[13px] font-semibold text-gray-900">{(avgPrice * product.quantity).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button className="p-2 rounded-lg text-gray-500 hover:text-apple-blue hover:bg-apple-blue/10 transition-all" onClick={() => openHistoryModal(product)} title="Ver Histórico">
                                                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                                        </button>
                                                        <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-blue hover:bg-apple-blue/10 transition-all" onClick={() => openEditModal(product)}>
                                                            Editar
                                                        </button>
                                                        <button className="p-2 rounded-lg text-gray-500 hover:text-apple-red hover:bg-apple-red/10 transition-all" onClick={() => setDeletingProduct(product)} title="Excluir">
                                                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </Card>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-16">
                        <p className="text-[15px] text-gray-500">Nenhum produto encontrado para os filtros selecionados.</p>
                    </div>
                )}
            </div>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingProduct ? 'Editar Produto' : 'Adicionar Produto'}>
                <ProductForm 
                    product={editingProduct}
                    categories={categories}
                    onSave={handleSave}
                    onCancel={() => setIsModalOpen(false)}
                />
            </Modal>
            
            <CategoryManagerModal
                isOpen={isCategoryModalOpen}
                onClose={() => setIsCategoryModalOpen(false)}
                categories={categories}
                addCategory={addCategory}
                updateCategory={updateCategory}
                deleteCategory={deleteCategory}
            />
            
            <ProductHistoryModal
                product={historyProduct}
                isOpen={isHistoryModalOpen}
                onClose={() => setIsHistoryModalOpen(false)}
                productEntries={productEntries}
                suppliers={suppliers}
            />

            <DeleteConfirmationModal
                product={deletingProduct}
                onClose={() => setDeletingProduct(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
};

export default Products;
