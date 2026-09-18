
import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, Product, Category, ProductEntry, Supplier } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { UNITS_OF_MEASURE, FRACTION_UNITS } from '../constants';
import { isFractionable, stockEquivalent, perPack } from '../lib/units';
import toast from 'react-hot-toast';

const ProductForm: React.FC<{ product?: Product; categories: Category[]; onSave: (product: any) => Promise<void>; onCancel: () => void; }> = ({ product, categories, onSave, onCancel }) => {
    const [name, setName] = useState(product?.name || '');
    const [description, setDescription] = useState(product?.description || '');
    const [categoryName, setCategoryName] = useState(product?.category?.name || '');
    const [quantity, setQuantity] = useState(product?.quantity || 0);
    const [unit, setUnit] = useState(product?.unit || 'Unidade');
    const [price, setPrice] = useState(product?.price || 0);
    const [allowFraction, setAllowFraction] = useState(isFractionable(product));
    const [fractionUnit, setFractionUnit] = useState(product?.fractionUnit || 'Folha');
    const [unitsPerPack, setUnitsPerPack] = useState<number>(product?.unitsPerPack && product.unitsPerPack > 1 ? product.unitsPerPack : 50);
    const [looseQuantity, setLooseQuantity] = useState<number>(product?.looseQuantity || 0);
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
            const productData = { 
                name, 
                description, 
                category: selectedCategory.id,
                quantity, 
                unit, 
                price,
                // Retirada fracionada (ex.: pacote com 50 folhas)
                fractionUnit: allowFraction ? fractionUnit.trim() : '',
                unitsPerPack: allowFraction ? Math.max(2, Math.floor(unitsPerPack) || 2) : 1,
                looseQuantity: allowFraction ? Math.max(0, Math.min(Math.floor(looseQuantity) || 0, (Math.floor(unitsPerPack) || 2) * 1000)) : 0,
            };
            if (allowFraction && !fractionUnit.trim()) {
                toast.error('Informe a unidade fracionada (ex.: Folha).');
                return;
            }
            await onSave(product ? { ...product, ...productData } : productData);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                    <div className="h-6 w-1 bg-primary-600 rounded-full"></div>
                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider">Informações Básicas</h3>
                </div>
                
                <div className="grid grid-cols-1 gap-4">
                    <Input 
                        label="Nome do Produto" 
                        placeholder="Ex: Papel A4 75g"
                        value={name} 
                        onChange={e => setName(e.target.value)} 
                        required 
                        disabled={isSaving}
                        className="rounded-xl border-slate-200 focus:ring-primary-500"
                    />
                    <Input 
                        label="Descrição" 
                        placeholder="Ex: Pacote com 500 folhas..."
                        value={description} 
                        onChange={e => setDescription(e.target.value)} 
                        required 
                        disabled={isSaving}
                        className="rounded-xl border-slate-200 focus:ring-primary-500"
                    />
                    <Select 
                        label="Categoria" 
                        value={categoryName} 
                        onChange={e => setCategoryName(e.target.value)} 
                        required 
                        disabled={isSaving}
                        className="rounded-xl border-slate-200 focus:ring-primary-500"
                    >
                        <option value="" disabled>Selecione uma categoria</option>
                        {categories.map(cat => <option key={cat.id} value={cat.name}>{cat.name}</option>)}
                    </Select>
                </div>
            </div>

            <div className="space-y-4 pt-2">
                <div className="flex items-center gap-2 mb-2">
                    <div className="h-6 w-1 bg-blue-500 rounded-full"></div>
                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider">Estoque & Valores</h3>
                </div>
                
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    <Input 
                        className="rounded-xl border-slate-200 focus:ring-primary-500" 
                        label="Quantidade" 
                        type="number" 
                        value={quantity} 
                        onChange={e => setQuantity(parseInt(e.target.value, 10))} 
                        required 
                        min="0" 
                        disabled={isSaving} 
                    />
                    <Select 
                        className="rounded-xl border-slate-200 focus:ring-primary-500" 
                        label="Unidade" 
                        value={unit} 
                        onChange={e => setUnit(e.target.value)} 
                        required 
                        disabled={isSaving}
                    >
                        {UNITS_OF_MEASURE.map(uom => <option key={uom} value={uom}>{uom}</option>)}
                    </Select>
                    <div className="col-span-2 lg:col-span-1">
                        <Input 
                            className="rounded-xl border-slate-200 focus:ring-primary-500" 
                            label="Preço Unitário (R$)" 
                            type="number" 
                            value={price} 
                            onChange={e => setPrice(parseFloat(e.target.value) || 0)} 
                            required 
                            min="0" 
                            step="0.0001" 
                            disabled={isSaving} 
                        />
                    </div>
                </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={allowFraction} onChange={e => setAllowFraction(e.target.checked)} disabled={isSaving} />
                    <span>
                        <span className="block font-bold text-gray-900">Permitir retirada fracionada</span>
                        <span className="block text-xs text-gray-500">Ex.: o estoque é controlado em <b>{unit}</b>, mas o setor pode pedir apenas algumas folhas/unidades de dentro da embalagem.</span>
                    </span>
                </label>
                {allowFraction && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="field-label">Unidade fracionada</label>
                            <input className="field" list="fraction-units" value={fractionUnit} onChange={e => setFractionUnit(e.target.value)} placeholder="Folha" disabled={isSaving} />
                            <datalist id="fraction-units">{FRACTION_UNITS.map(u => <option key={u} value={u} />)}</datalist>
                        </div>
                        <Input label={`Quantidade por ${unit}`} type="number" min="2" value={unitsPerPack} onChange={e => setUnitsPerPack(parseInt(e.target.value, 10) || 0)} disabled={isSaving} hint={`1 ${unit} = ${unitsPerPack || 0} ${fractionUnit || 'unid.'}`} />
                        <Input label={`${fractionUnit || 'Frações'} avulsas (embalagem aberta)`} type="number" min="0" value={looseQuantity} onChange={e => setLooseQuantity(parseInt(e.target.value, 10) || 0)} disabled={isSaving} hint="Saldo de embalagens já abertas" />
                        <p className="sm:col-span-3 text-xs text-gray-600 bg-white rounded-lg border border-gray-200 px-3 py-2">
                            Estoque total: <b>{quantity} {unit}</b>{looseQuantity ? <> + <b>{looseQuantity} {fractionUnit}</b></> : null} = <b>{(quantity * (unitsPerPack || 1) + (looseQuantity || 0)).toLocaleString('pt-BR')} {fractionUnit}</b>.
                            {' '}Custo por {fractionUnit || 'fração'}: <b>{((price || 0) / (unitsPerPack || 1)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}</b>.
                        </p>
                    </div>
                )}
            </div>

            <div className="flex justify-end items-center gap-3 pt-6 border-t border-slate-100">
                <Button 
                    type="button" 
                    variant="secondary" 
                    onClick={onCancel} 
                    disabled={isSaving}
                    className="px-6 rounded-xl font-bold !text-slate-600 !bg-slate-100 hover:!bg-slate-200 transition-all border-0"
                >
                    Cancelar
                </Button>
                <Button 
                    type="submit" 
                    disabled={isSaving}
                    className={`px-8 rounded-xl font-bold text-white shadow-lg transition-all duration-300 ${isSaving ? 'bg-slate-400' : 'gradient-blue premium-shadow-hover hover:scale-[1.02]'}`}
                >
                    {isSaving ? (
                        <span className="flex items-center gap-2">
                            <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Salvando...
                        </span>
                    ) : 'Salvar Produto'}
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
        // Confirmation is handled with a simple browser confirm here for speed, 
        // but we could use a custom modal if needed. The user wanted UX improvement.
        if (window.confirm('Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.')) {
            await deleteCategory(categoryId);
            toast.success('Categoria excluída!');
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gerir Categorias">
            <div className="space-y-6">
                <form onSubmit={handleAddCategory} className="flex gap-3">
                    <Input
                        placeholder="Nome da nova categoria..."
                        value={newCategoryName}
                        onChange={e => setNewCategoryName(e.target.value)}
                        className="flex-grow rounded-xl border-slate-200 focus:ring-primary-500"
                    />
                    <Button type="submit" className="gradient-blue text-white font-bold rounded-xl px-6 premium-shadow-hover">
                        Adicionar
                    </Button>
                </form>
                
                <div className="space-y-3">
                     <div className="flex items-center gap-2 mb-2">
                        <div className="h-5 w-1 bg-slate-300 rounded-full"></div>
                        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Categorias Existentes</h3>
                    </div>
                    <div className="max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                        <ul className="space-y-2">
                            {categories.map(cat => (
                                <li key={cat.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50 border border-slate-100/50 hover:bg-white hover:border-blue-100 hover:shadow-sm transition-all group">
                                    {editingCategory?.id === cat.id ? (
                                        <div className="flex-grow flex gap-2">
                                            <Input
                                                value={editingCategory.name}
                                                onChange={e => setEditingCategory({ ...editingCategory, name: e.target.value })}
                                                className="flex-grow rounded-lg border-blue-200 py-1"
                                                autoFocus
                                            />
                                            <div className="flex gap-1">
                                                <button onClick={handleUpdateCategory} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                                                </button>
                                                <button onClick={() => setEditingCategory(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <span className="text-slate-700 font-medium">{cat.name}</span>
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                    onClick={() => setEditingCategory({ id: cat.id, name: cat.name })}
                                                    className="p-2 text-slate-400 hover:text-primary-600 hover:bg-blue-50 rounded-lg transition-all"
                                                    title="Editar"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteCategory(cat.id)}
                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                    title="Excluir"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </li>
                            ))}
                        </ul>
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
            <div className="space-y-6">
                <div className="bg-red-50/50 p-4 rounded-2xl border border-red-100">
                    <p className="text-slate-800 font-medium">
                        Tem certeza que deseja remover <span className="font-bold text-red-700">{product.name}</span>?
                    </p>
                    <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                        Para preservar a integridade dos relatórios, produtos com histórico serão apenas <span className="font-bold">desativados</span>.
                    </p>
                </div>
                
                <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Confirmação de Segurança</p>
                    <p className="text-sm text-slate-600">Digite o nome do produto para confirmar:</p>
                    <Input
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        placeholder={product.name}
                        disabled={isDeleting}
                        className="rounded-xl border-slate-200 focus:ring-red-500"
                    />
                </div>

                {error && (
                    <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-xl text-sm font-bold animate-shake">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                        {error}
                    </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 border-t border-slate-100">
                    <Button 
                        type="button" 
                        variant="secondary" 
                        onClick={onClose} 
                        disabled={isDeleting}
                        className="rounded-xl px-6 font-bold !text-slate-600 !bg-slate-100 border-0 hover:!bg-slate-200 transition-all"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleConfirm}
                        disabled={isDeleting || confirmationText.toLowerCase() !== product.name.toLowerCase()}
                        className={`rounded-xl px-6 font-bold shadow-lg transition-all duration-300 ${isDeleting ? 'bg-slate-400' : 'bg-red-600 hover:bg-red-700 premium-shadow-hover hover:scale-[1.02]'}`}
                    >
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
                
                // Safely handle supplierId which might be populated or just an ID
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
            <div className="space-y-6">
                <div className="flex items-center gap-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-100">
                    <div className="h-10 w-10 bg-blue-100 rounded-xl flex items-center justify-center text-primary-600">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                    </div>
                    <div>
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-widest">Resumo de Movimentação</p>
                        <p className="text-slate-800 font-medium">Este produto possui <span className="text-primary-600 font-bold">{history.length}</span> entradas registradas.</p>
                    </div>
                </div>

                {history.length > 0 ? (
                    <div className="overflow-hidden rounded-2xl border border-slate-100 shadow-sm max-h-[50vh] overflow-y-auto custom-scrollbar">
                        <table className="min-w-full divide-y divide-slate-100">
                            <thead className="bg-slate-50 sticky top-0 z-10">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-widest">Data</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-widest">Nº Nota</th>
                                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-widest">Fornecedor</th>
                                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-400 uppercase tracking-widest">Qtd.</th>
                                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-400 uppercase tracking-widest">Preço Unit.</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-50">
                                {history.map((record) => (
                                    <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-4 py-3 text-sm text-slate-600 font-medium whitespace-nowrap">
                                            {record.date.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                        </td>
                                        <td className="px-4 py-3 text-sm font-bold text-primary-600 whitespace-nowrap">
                                            #{record.invoiceNumber}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-slate-500 truncate max-w-[150px]" title={record.supplierName}>
                                            {record.supplierName}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-slate-900 font-bold text-right">
                                            {record.quantity}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-primary-600 font-bold text-right">
                                            {record.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="text-center py-10 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                        <p className="text-slate-400 font-medium">Nenhum registro de entrada encontrado.</p>
                    </div>
                )}

                <div className="flex justify-end pt-2">
                    <Button variant="secondary" onClick={onClose} className="rounded-xl border-0 !bg-slate-100 !text-slate-600 font-bold px-6 py-2 hover:!bg-slate-200 transition-all">Fechar</Button>
                </div>
            </div>
        </Modal>
    );
};

const SearchIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);

const ClockIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const Products: React.FC = () => {
    const { user } = useAuth();
    const { products, categories, productEntries, suppliers, productPriceStats, addProduct, updateProduct, deleteProduct, addCategory, updateCategory, deleteCategory } = useData();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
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
            
            return isActive && matchesCategory && matchesSearch;
        });

        return filtered.reduce((acc, product) => {
            const category = product.category?.name || 'Sem Categoria';
            if (!acc[category]) {
                acc[category] = [];
            }
            acc[category].push(product);
            return acc;
        }, {} as Record<string, Product[]>);
    }, [products, searchTerm, selectedCategory]);
    
    const { totalStockValue, grandTotalValue } = useMemo(() => {
        let filteredTotal = 0;
        let grandTotal = 0;

        // Calcula total filtrado
        Object.values(filteredAndGroupedProducts)
            .flat()
            .forEach((product: Product) => {
                const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                filteredTotal += avgPrice * stockEquivalent(product);
            });

        // Calcula total geral (apenas ativos para condizer com a tela principal)
        products
            .filter(p => (p as any).isActive !== false)
            .forEach((product: Product) => {
                const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                grandTotal += avgPrice * stockEquivalent(product);
            });

        return { 
            totalStockValue: roundToTwo(filteredTotal), 
            grandTotalValue: roundToTwo(grandTotal) 
        };
    }, [filteredAndGroupedProducts, products, productPriceStats]);

    // Função auxiliar local (copiada de Reports para consistência)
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
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div>
                    <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight text-gradient">Produtos em Estoque</h1>
                    <p className="text-slate-500 mt-2 font-medium">Gerencie seu inventário com precisão e clareza.</p>
                </div>
                
                {user?.role === Role.Admin && (
                    <div className="flex flex-wrap gap-4">
                        <div className="bg-white premium-shadow border border-slate-100 rounded-2xl px-6 py-4 flex flex-col items-center justify-center min-w-[220px]">
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1 text-center w-full">
                                {selectedCategory === 'all' && !searchTerm ? 'Valor Total em Estoque' : 'Valor Total Exibido'}
                            </p>
                            <p className="text-2xl font-black text-primary-700">
                                {totalStockValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </p>
                            {(selectedCategory !== 'all' || searchTerm) && (
                                <p className="text-[10px] font-bold text-slate-400 mt-1">
                                    Geral: {grandTotalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                             <Button onClick={openAddModal} className="gradient-blue text-white premium-shadow-hover rounded-xl px-6 py-3 font-bold flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" /></svg>
                                Novo Produto
                            </Button>
                            <Button onClick={() => setIsCategoryModalOpen(true)} variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-200 border-0 rounded-xl px-6 py-2 transition-all duration-300 font-bold text-sm">Gerir Categorias</Button>
                        </div>
                    </div>
                )}
            </div>

            <Card className="p-6 premium-shadow border-0 rounded-3xl bg-white/80 backdrop-blur-md">
                <div className="flex flex-col md:flex-row gap-6 items-center">
                    <div className="relative flex-grow w-full md:w-auto">
                        <Input 
                            placeholder="Pesquisar por nome, descrição ou referência..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="w-full !py-4 pl-12 bg-slate-50/50 border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary-500 transition-all text-slate-700 placeholder:text-slate-400 font-medium"
                            icon={<SearchIcon />}
                        />
                    </div>
                    
                    <div className="hidden md:flex gap-2 overflow-x-auto pb-1 max-w-full">
                        {allCategoriesForFilter.map(cat => (
                            <button
                                key={cat}
                                onClick={() => setSelectedCategory(cat)}
                                className={`whitespace-nowrap px-5 py-2.5 rounded-xl font-bold text-sm transition-all duration-300 ${
                                    selectedCategory === cat
                                    ? 'bg-primary-600 text-white shadow-lg shadow-blue-200'
                                    : 'text-slate-500 hover:bg-slate-100 bg-transparent'
                                }`}
                            >
                                {cat === 'all' ? 'Todos' : cat}
                            </button>
                        ))}
                    </div>

                    <div className="md:hidden w-full">
                        <Select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)} className="rounded-2xl border-slate-200 py-3 px-4 font-bold text-slate-700">
                            {allCategoriesForFilter.map(cat => (
                                <option key={cat} value={cat}>{cat === 'all' ? 'Todas as Categorias' : cat}</option>
                            ))}
                        </Select>
                    </div>
                </div>
            </Card>
            <div className="space-y-12">
                {displayedCategories.length > 0 ? (
                    displayedCategories.map(category => (
                        <div key={category} className="animate-slide-up">
                            <div className="flex items-center gap-4 mb-6">
                                <h2 className="text-xl font-bold text-gray-800 whitespace-nowrap">{category}</h2>
                                <div className="h-px w-full bg-gradient-to-r from-gray-200 to-transparent"></div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                                {filteredAndGroupedProducts[category].map(product => {
                                    const avgPrice = productPriceStats.get(product.id)?.averagePrice ?? product.price ?? 0;
                                    const isLowStock = product.quantity <= 5; // Limiar simples para exemplo
                                    const isOutOffStock = product.quantity === 0 && !(isFractionable(product) && (product.looseQuantity || 0) > 0);

                                    return (
                                        <Card key={product.id} className={`group flex flex-col premium-shadow premium-shadow-hover transition-all duration-300 border-0 overflow-hidden rounded-2xl ${isOutOffStock ? 'opacity-80' : ''}`}>
                                            <div className="p-6 flex-grow space-y-4">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-xl text-gray-900 group-hover:text-primary-700 transition-colors duration-300 line-clamp-1" title={product.name}>{product.name}</h3>
                                                        <p className="text-gray-500 text-xs font-medium uppercase tracking-wider mt-1">REF: {product.id.slice(-6).toUpperCase()}</p>
                                                    </div>
                                                    {isOutOffStock ? (
                                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-100 text-red-700 uppercase tracking-tighter animate-pulse">Sem Estoque</span>
                                                    ) : isLowStock && (
                                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 uppercase tracking-tighter">Estoque Baixo</span>
                                                    )}
                                                </div>
                                                
                                                <p className="text-gray-600 text-sm line-clamp-2 min-h-[40px] italic">{product.description}</p>
                                                
                                                <div className="pt-2 flex items-end justify-between border-t border-gray-100">
                                                    <div className="space-y-1">
                                                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Quantidade</p>
                                                        <div className="flex items-baseline gap-1">
                                                            <span className={`text-4xl font-extrabold tracking-tight ${isOutOffStock ? 'text-red-600' : isLowStock ? 'text-amber-600' : 'text-primary-700'}`}>{product.quantity}</span>
                                                            <span className="text-sm font-medium text-gray-500 uppercase">{product.unit || 'unid.'}</span>
                                                        </div>
                                                        {isFractionable(product) && (
                                                            <p className="text-xs font-semibold text-primary-700">
                                                                {product.looseQuantity ? `+ ${product.looseQuantity} ${product.fractionUnit} avulsas · ` : ''}{perPack(product)} {product.fractionUnit}/{product.unit}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="p-5 bg-gradient-to-tr from-gray-50 to-white border-t border-gray-50 flex flex-col gap-3">
                                                {user?.role === Role.Admin && (
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="bg-white/60 backdrop-blur-sm p-3 rounded-xl border border-gray-100 flex flex-col items-center justify-center">
                                                            <p className="text-[9px] text-gray-400 font-bold uppercase mb-1">Custo Médio</p>
                                                            <p className="text-sm font-bold text-primary-600">{avgPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                        <div className="bg-white/60 backdrop-blur-sm p-3 rounded-xl border border-gray-100 flex flex-col items-center justify-center">
                                                            <p className="text-[9px] text-gray-400 font-bold uppercase mb-1">Total em Estoque</p>
                                                            <p className="text-sm font-bold text-gray-900">{(avgPrice * stockEquivalent(product)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                    </div>
                                                )}
                                                
                                                {user?.role === Role.Admin && (
                                                    <div className="flex items-center justify-end gap-2 mt-2">
                                                        <Button 
                                                            variant="secondary" 
                                                            className="p-2.5 rounded-xl hover:bg-white hover:text-primary-700 transition-all duration-300" 
                                                            onClick={() => openHistoryModal(product)}
                                                            title="Ver Histórico"
                                                        >
                                                            <ClockIcon />
                                                        </Button>
                                                        <Button 
                                                            variant="secondary" 
                                                            className="px-4 py-2 text-xs font-bold rounded-xl hover:bg-white hover:text-primary-700 transition-all duration-300 flex-grow" 
                                                            onClick={() => openEditModal(product)}
                                                        >
                                                            Editar
                                                        </Button>
                                                        <Button 
                                                            variant="danger" 
                                                            className="p-2.5 rounded-xl transition-all duration-300" 
                                                            onClick={() => setDeletingProduct(product)}
                                                            title="Excluir"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                            </svg>
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        </Card>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="text-center py-12">
                        <p className="text-gray-500">Nenhum produto encontrado para os filtros selecionados.</p>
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
