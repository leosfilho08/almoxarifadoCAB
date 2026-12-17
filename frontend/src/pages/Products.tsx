
import React, { useState, useMemo, useEffect } from 'react';
import { Badge } from '../components/ui/Badge';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { PageHeader, EmptyState, Segmented, StatCard, useDebounced } from '../components/ui/Common';
import { IconBox, IconPlus, IconSearch, IconEdit, IconTrash, IconClock, IconAlert, IconDownload, IconTag, IconArrowUp, IconArrowDown, IconChart, IconCamera } from '../components/ui/Icons';
import { CameraScanner } from '../components/CameraScanner';
import { cn } from '../components/ui/cn';
import { brl, normalize, shortId, round2 } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { SearchSelect } from '../components/ui/SearchSelect';
import { MergeProductsModal } from '../components/MergeProductsModal';
import { FractionFields } from '../components/FractionFields';
import { SimilarProductsWarning } from '../components/SimilarProductsWarning';
import { ProductPhotoEditor } from '../components/ProductPhotoEditor';
import { uploadProductPhoto } from '../lib/api';
import { emojiDoProduto } from '../lib/emojiProduto';
import { UnitsCleanupModal } from '../components/UnitsCleanupModal';
import { DuplicatesModal } from '../components/DuplicatesModal';
import { AliasReviewModal } from '../components/AliasReviewModal';
import { AliasEditor } from '../components/AliasEditor';
import { produtoTexto, apelidoEncontrado } from '../lib/search';
import { downloadCSV, csvNum } from '../lib/print';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, Product, Category, ProductEntry, Supplier } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { UNITS_OF_MEASURE, FRACTION_UNITS, unidadesComAtual } from '../constants';
import { isFractionable, stockEquivalent, perPack } from '../lib/units';
import toast from 'react-hot-toast';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { StorageLocationSelect, useStorageName } from '../components/StorageLocationSelect';

const ProductForm: React.FC<{ product?: Product; categories: Category[]; products?: Product[]; onSave: (product: any) => Promise<void>; onCancel: () => void; onMerged?: () => void; }> = ({ product, categories, products = [], onSave, onCancel, onMerged }) => {
    const [mesclarCom, setMesclarCom] = useState<Product | null>(null);
    const [name, setName] = useState(product?.name || '');
    const [description, setDescription] = useState(product?.description || '');
    const [categoryName, setCategoryName] = useState(product?.category?.name || '');
    const [quantity, setQuantity] = useState(product?.quantity || 0);
    const [unit, setUnit] = useState(product?.unit || 'Unidade');
    const [price, setPrice] = useState(product?.price || 0);
    const [barcode, setBarcode] = useState(product?.barcode || '');
    const [fotoPendente, setFotoPendente] = useState<any>(null);
    const [reorderPoint, setReorderPoint] = useState<string>(product?.reorderPoint != null ? String(product.reorderPoint) : '');
    const [idealStock, setIdealStock] = useState<string>((product as any)?.idealStock != null ? String((product as any).idealStock) : '');
    const [allowFraction, setAllowFraction] = useState(isFractionable(product));
    const [fractionUnit, setFractionUnit] = useState(product?.fractionUnit || '');
    const [unitsPerPack, setUnitsPerPack] = useState<number>(product?.unitsPerPack && product.unitsPerPack > 1 ? product.unitsPerPack : 0);
    const [looseQuantity, setLooseQuantity] = useState<number>(product?.looseQuantity || 0);
    const [storageLocation, setStorageLocation] = useState<string>(product?.storageLocation || '');
    const [aliases, setAliases] = useState<string[]>(product?.aliases || []);
    const [details, setDetails] = useState(product?.details || '');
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
                barcode: barcode.replace(/\D/g, ''),
                reorderPoint: reorderPoint === '' ? null : Math.max(0, Number(reorderPoint) || 0),
                idealStock: idealStock === '' ? null : Math.max(0, Number(idealStock) || 0),
                storageLocation: storageLocation || '',
                aliases,
                details: details.trim(),
                // Retirada fracionada (ex.: pacote com 50 folhas)
                fractionUnit: allowFraction ? fractionUnit.trim() : '',
                unitsPerPack: allowFraction ? Math.max(2, Math.floor(unitsPerPack) || 2) : 1,
                looseQuantity: allowFraction ? Math.max(0, Math.min(Math.floor(looseQuantity) || 0, (Math.floor(unitsPerPack) || 2) * 1000)) : 0,
            };
            if (allowFraction && (Math.floor(unitsPerPack) || 0) < 2) {
                toast.error(`Informe quantas ${fractionUnit.trim() || 'subunidades'} há em 1 ${unit} (mínimo 2).`);
                return;
            }
            if (allowFraction && !fractionUnit.trim()) {
                toast.error('Informe o nome da subunidade (ex.: Folha, Metro, Grama).');
                return;
            }
            await onSave(product ? { ...product, ...productData } : { ...productData, __fotoPendente: fotoPendente });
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
                    <div>
                        <label className="mb-1 block text-sm font-semibold text-gray-700">Detalhes para quem pede <span className="font-normal text-gray-400">(opcional)</span></label>
                        <textarea value={details} onChange={(e) => setDetails(e.target.value)} disabled={isSaving} maxLength={800} rows={3} data-testid="campo-detalhes"
                            placeholder="Ex.: Pano de chão branco 50×70 cm, 100% algodão, para limpeza de salas e corredores. Vem 1 unidade."
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none" />
                        <p className="mt-1 text-xs text-gray-500">Aparece para o solicitante em “Ver detalhes”: marca, tamanho, cor, para que serve, o que vem na embalagem. {details.length}/800</p>
                    </div>
                    <AliasEditor name={name} value={aliases} onChange={setAliases} disabled={isSaving} />
                    <SearchSelect
                        label="Categoria" required disabled={isSaving}
                        value={categoryName} onChange={setCategoryName}
                        options={categories.map(cat => ({ value: cat.name, label: cat.name }))}
                        placeholder="Selecione uma categoria"
                        searchPlaceholder="Buscar categoria..."
                        emptyText="Nenhuma categoria com esse nome."
                    />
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
                        {unidadesComAtual(unit).map(uom => <option key={uom} value={uom}>{uom}</option>)}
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

            {name.trim().length >= 4 && <SimilarProductsWarning name={name} products={products} ignoreId={product?.id} onMerge={product ? (p) => setMesclarCom(p) : undefined} />}
            {product && mesclarCom && <MergeProductsModal atual={product} outro={mesclarCom} onClose={() => setMesclarCom(null)} onMerged={() => { setMesclarCom(null); onMerged?.(); }} />}

            <ProductPhotoEditor
                productId={product?.id}
                photoUrl={product?.photo?.url}
                photoCredit={product?.photo?.credit}
                barcode={barcode.replace(/\D/g, '') || product?.barcode}
                onPending={setFotoPendente}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label={`Estoque mínimo (em ${unit || 'unidades'}) — opcional`} type="number" min="0" step="1" value={reorderPoint}
                    onChange={e => setReorderPoint(e.target.value)} disabled={isSaving} placeholder="Vazio = usa o limite geral"
                    hint="Abaixo deste saldo o produto entra na lista de compras. Ex.: papel A4 = 20 pacotes." />
                <Input label={`Estoque ideal (em ${unit || 'unidades'}) — opcional`} type="number" min="0" step="1" value={idealStock}
                    onChange={e => setIdealStock(e.target.value)} disabled={isSaving} placeholder="Vazio = calcula pelo consumo"
                    hint="Quanto se quer ter em casa depois da compra. Ex.: 60 pacotes." />
            </div>

            <Input label="Código de barras (EAN) — opcional" value={barcode} onChange={e => setBarcode(e.target.value)} disabled={isSaving}
                placeholder="Bipe com o leitor ou digite" inputMode="numeric" hint="Permite lançar a entrada e localizar o produto com o leitor de código de barras." />

            <div data-testid="campo-local-produto">
                <StorageLocationSelect label="Onde fica guardado (armário / prateleira)" value={storageLocation} onChange={setStorageLocation} disabled={isSaving} />
                <p className="mt-1 text-xs text-gray-500">Opcional. Ajuda a achar o item e entra no QR Code do armário ou da prateleira.</p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={allowFraction} onChange={e => setAllowFraction(e.target.checked)} disabled={isSaving} />
                    <span>
                        <span className="block font-bold text-gray-900">Permitir retirada fracionada</span>
                        <span className="block text-xs text-gray-500">Ex.: o estoque é controlado em <b>{unit}</b>, mas o setor pode pedir só uma parte: folhas de um pacote, metros de um rolo, gramas de um quilo, unidades de uma caixa…</span>
                    </span>
                </label>
                {allowFraction && (
                    <FractionFields unit={unit} price={price} quantity={quantity} disabled={isSaving}
                        fractionUnit={fractionUnit} unitsPerPack={unitsPerPack} looseQuantity={looseQuantity}
                        onFractionUnit={setFractionUnit} onUnitsPerPack={setUnitsPerPack} onLooseQuantity={setLooseQuantity} />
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
        if (await confirm('Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita.')) {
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
    onViewKardex?: (productId: string) => void;
}> = ({ product, isOpen, onClose, productEntries, suppliers, onViewKardex }) => {
    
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
        <Modal isOpen={isOpen} onClose={onClose} title={`Histórico: ${product.name}`}
            subtitle="Esta lista mostra só as compras (entradas). Para ver também saídas, devoluções e o saldo ao longo do tempo, abra o Kardex completo."
            footer={onViewKardex && (
                <div className="flex justify-end">
                    <Button icon={<IconChart className="h-4 w-4" />} onClick={() => { onViewKardex(product.id); onClose(); }}>Ver Kardex completo</Button>
                </div>
            )}>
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


type StockFilter = 'all' | 'in' | 'low' | 'out';

/** Miniatura do produto na lista (carrega só quando aparece na tela). */
const Miniatura: React.FC<{ p: Product }> = ({ p }) => (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
        {p.photo?.thumbUrl
            ? <img src={p.photo.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
            : <div className="flex h-full w-full items-center justify-center bg-gray-50 text-xl" title="Sem foto — emoji provisório" aria-hidden="true">{emojiDoProduto(p.name, p.category?.name) || <span className="text-[9px] font-semibold uppercase text-gray-300">sem foto</span>}</div>}
    </div>
);
type SortKey = 'name' | 'stock-asc' | 'stock-desc' | 'value-desc' | 'category';
const LOW_KEY = 'gap-low-stock';

/** Situação do estoque considerando embalagens fechadas + unidades avulsas. */
const stockStatus = (p: Product, threshold: number): 'out' | 'low' | 'ok' => {
    const eq = stockEquivalent(p);
    if (eq <= 0) return 'out';
    // ponto de reposição do próprio produto; sem ele, o limite geral
    if (eq <= (p.reorderPoint ?? threshold - 1)) return 'low';
    return 'ok';
};

/** Cor estável por categoria para o fundo do produto sem foto. */
const MATIZES = [24, 200, 160, 262, 340, 45, 190, 12];
const matizDe = (txt: string) => { let h = 0; for (const c of txt) h = (h * 31 + c.charCodeAt(0)) >>> 0; return MATIZES[h % MATIZES.length]; };
const iniciais = (nome: string) => nome.split(/\s+/).filter((w) => w.length > 2 || /\d/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || nome.slice(0, 2).toUpperCase();

/** Imagem do cartão: foto do produto ou ilustração com iniciais na cor da categoria. */
const ImagemCartao: React.FC<{ p: Product; categoria: string }> = ({ p, categoria }) => {
    const h = matizDe(categoria);
    const emoji = emojiDoProduto(p.name, categoria);
    return p.photo?.url
        ? <img src={p.photo.url} alt={p.name} loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-105" />
        : <div className="ph-art flex h-full w-full items-center justify-center" style={{ ['--h' as any]: h }} aria-hidden="true">
            {emoji
                ? <span className="select-none text-6xl drop-shadow-sm transition-transform duration-500 group-hover:scale-110" role="img" aria-label="Ilustração provisória do produto">{emoji}</span>
                : <span className="ph-art-txt text-4xl font-black tracking-tight">{iniciais(p.name)}</span>}
        </div>;
};

const StatusBadge: React.FC<{ status: 'out' | 'low' | 'ok' }> = ({ status }) =>
    status === 'out' ? <Badge variant="danger">Sem estoque</Badge>
        : status === 'low' ? <Badge variant="warning">Baixo</Badge>
            : <Badge variant="success">Em estoque</Badge>;

const Products: React.FC<{ onViewKardex?: (productId: string) => void }> = ({ onViewKardex }) => {
    const confirm = useConfirm();
    const { user } = useAuth();
    const isAdmin = hasPermission(user as any, PERMISSIONS.PRODUCT_WRITE as any);
    const { products, categories, productEntries, suppliers, productPriceStats, refresh, addProduct, updateProduct, deleteProduct, addCategory, updateCategory, deleteCategory, storageLocations } = useData();
    const nomeLocal = useStorageName();

    const [search, setSearch] = useState('');
    const [localFiltro, setLocalFiltro] = useState<'all' | 'sem' | string>('all');   // armário/prateleira
    const [scanner, setScanner] = useState(false);
    const [category, setCategory] = useState('all');
    const [stockFilter, setStockFilter] = useState<StockFilter>(() => (sessionStorage.getItem('gap-products-stock') as StockFilter) || 'all');
    const [sort, setSort] = useState<SortKey>('name');
    const [semFoto, setSemFoto] = useState(false);
    const [notaFiltro, setNotaFiltro] = useState<'all' | 'com' | 'sem'>('all');
    const [padronizando, setPadronizando] = useState(false);
    const [revisandoDuplicados, setRevisandoDuplicados] = useState(false);
    const [sugerindoApelidos, setSugerindoApelidos] = useState(false);
    const [perPage, setPerPage] = useState(50);
    const [modo, setModo] = useState<'lista' | 'cartoes'>(() => { try { return localStorage.getItem('gap-products-view') === 'lista' ? 'lista' : 'cartoes'; } catch { return 'cartoes'; } });
    const trocarModo = (m: 'lista' | 'cartoes') => { setModo(m); try { localStorage.setItem('gap-products-view', m); } catch { /* ok */ } };
    const [threshold] = useState(() => Number(localStorage.getItem(LOW_KEY)) || 20);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | undefined>(undefined);
    const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
    const [historyProduct, setHistoryProduct] = useState<Product | undefined>(undefined);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const q = useDebounced(normalize(search), 150);

    useEffect(() => { sessionStorage.setItem('gap-products-stock', stockFilter); }, [stockFilter]);

    // Quantas notas fiscais (entradas) citam cada produto — base do filtro "sem nota vinculada"
    const notasPorProduto = useMemo(() => {
        const m = new Map<string, number>();
        for (const e of productEntries || []) {
            const vistos = new Set<string>();
            for (const it of (e as any).items || []) {
                const id = it.productId?.id || it.productId?._id || it.productId;
                if (id) vistos.add(String(id));
            }
            vistos.forEach((id) => m.set(id, (m.get(id) || 0) + 1));
        }
        return m;
    }, [productEntries]);

    // Linhas pré-calculadas (custo médio, valor, situação e texto de busca) — uma única passada
    const rows = useMemo(() => products
        .filter((p) => p.isActive !== false)
        .map((p) => {
            const avg = productPriceStats.get(p.id)?.averagePrice ?? p.price ?? 0;
            const eq = stockEquivalent(p);
            return {
                p, avg, eq,
                notas: notasPorProduto.get(String(p.id)) || 0,
                value: round2(avg * eq),
                status: stockStatus(p, threshold),
                categoryName: p.category?.name || 'Sem categoria',
                text: produtoTexto(p, `${shortId(p.id)} ${p.id} ${p.category?.name || ''} ${p.barcode || ''} ${nomeLocal(p.storageLocation)}`),
            };
        }), [products, productPriceStats, threshold, notasPorProduto, nomeLocal]);

    const byCategory = useMemo(() => rows.filter((r) => category === 'all' || r.p.category?.id === category), [rows, category]);
    const counts = useMemo(() => ({
        all: byCategory.length,
        in: byCategory.filter((r) => r.status !== 'out').length,
        low: byCategory.filter((r) => r.status === 'low').length,
        out: byCategory.filter((r) => r.status === 'out').length,
    }), [byCategory]);

    const filtered = useMemo(() => {
        const list = byCategory.filter((r) =>
            (stockFilter === 'all' || (stockFilter === 'in' && r.status !== 'out') || (stockFilter === 'low' && r.status === 'low') || (stockFilter === 'out' && r.status === 'out'))
            && (!q || r.text.includes(q))
            && (!semFoto || !r.p.photo?.url)
            && (localFiltro === 'all' || (localFiltro === 'sem' ? !r.p.storageLocation : r.p.storageLocation === localFiltro))
            && (notaFiltro === 'all' || (notaFiltro === 'com' ? r.notas > 0 : r.notas === 0)));
        const cmp = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' }).compare;
        switch (sort) {
            case 'stock-asc': return list.sort((a, b) => a.eq - b.eq || cmp(a.p.name, b.p.name));
            case 'stock-desc': return list.sort((a, b) => b.eq - a.eq || cmp(a.p.name, b.p.name));
            case 'value-desc': return list.sort((a, b) => b.value - a.value);
            case 'category': return list.sort((a, b) => cmp(a.categoryName, b.categoryName) || cmp(a.p.name, b.p.name));
            default: return list.sort((a, b) => cmp(a.p.name, b.p.name));
        }
    }, [byCategory, stockFilter, q, sort, semFoto, notaFiltro, localFiltro]);

    const totals = useMemo(() => ({
        filteredValue: round2(filtered.reduce((s, r) => s + r.value, 0)),
        grandValue: round2(rows.reduce((s, r) => s + r.value, 0)),
    }), [filtered, rows]);

    const pg = usePagination(filtered, perPage, `${category}|${stockFilter}|${q}|${sort}|${perPage}|${notaFiltro}|${semFoto}|${localFiltro}`);
    const categoryCounts = useMemo(() => {
        const m = new Map<string, number>();
        rows.forEach((r) => r.p.category?.id && m.set(r.p.category.id, (m.get(r.p.category.id) || 0) + 1));
        return m;
    }, [rows]);

    const handleSave = async (productData: any) => {
        const { __fotoPendente, ...dados } = productData;
        if ('id' in dados) await updateProduct(dados);
        else {
            const criado: any = await addProduct(dados);
            // Produto novo com foto escolhida no cadastro: envia agora que existe o id
            const id = criado?.id || criado?._id;
            if (__fotoPendente && id) {
                try { await uploadProductPhoto(id, __fotoPendente.foto.foto, __fotoPendente.foto.miniatura, __fotoPendente.origem); await refresh(['products'] as any); }
                catch (e: any) { toast.error(`Produto salvo, mas a foto não: ${e.message}`); }
            }
        }
        setIsModalOpen(false);
        setEditingProduct(undefined);
    };

    const exportCsv = () => downloadCSV('produtos_estoque',
        ['Ref.', 'Produto', 'Descrição', 'Categoria', 'Local', 'Estoque', 'Unidade', 'Avulsas', 'Situação', 'Notas fiscais', 'Custo médio', 'Valor em estoque'],
        filtered.map((r) => [shortId(r.p.id), r.p.name, r.p.description, r.categoryName, nomeLocal(r.p.storageLocation), r.p.quantity, r.p.unit,
            isFractionable(r.p) ? `${r.p.looseQuantity || 0} ${r.p.fractionUnit}` : '',
            r.status === 'out' ? 'Sem estoque' : r.status === 'low' ? 'Baixo' : 'Em estoque', r.notas, csvNum(r.avg, 4), csvNum(r.value)]),
        ['', 'TOTAL', '', '', '', '', '', '', '', '', '', csvNum(totals.filteredValue)]);

    const clear = () => { setSearch(''); setCategory('all'); setStockFilter('all'); setSort('name'); setNotaFiltro('all'); setSemFoto(false); setLocalFiltro('all'); };
    const hasFilters = !!search || category !== 'all' || stockFilter !== 'all' || notaFiltro !== 'all' || semFoto || localFiltro !== 'all';

    const Actions: React.FC<{ p: Product }> = ({ p }) => (
        <div className="flex items-center justify-end gap-0.5">
            <button onClick={() => { setHistoryProduct(p); setIsHistoryModalOpen(true); }} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="Histórico de compras" aria-label={`Histórico de ${p.name}`}><IconClock className="h-4 w-4" /></button>
            {isAdmin && <button onClick={() => { setEditingProduct(p); setIsModalOpen(true); }} className="rounded-lg p-2 text-gray-400 hover:bg-primary-50 hover:text-primary-700" title="Editar" aria-label={`Editar ${p.name}`}><IconEdit className="h-4 w-4" /></button>}
            {isAdmin && <button onClick={() => setDeletingProduct(p)} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Excluir" aria-label={`Excluir ${p.name}`}><IconTrash className="h-4 w-4" /></button>}
        </div>
    );

    const StockCell: React.FC<{ r: typeof rows[number] }> = ({ r }) => (
        <div className="text-right leading-tight">
            <span className={cn('text-base font-black tabular-nums', r.status === 'out' ? 'text-rose-600' : r.status === 'low' ? 'text-amber-600' : 'text-gray-900')}>
                {r.p.quantity.toLocaleString('pt-BR')}
            </span>
            <span className="ml-1 text-xs font-semibold uppercase text-gray-500">{r.p.unit}</span>
            {(r.p as any).reservedUnits > 0 && (
                <p className="text-[11px] font-semibold text-amber-700" title="Separado para pedidos autorizados que ainda não foram retirados">
                    {Math.round(((r.p as any).reservedUnits / perPack(r.p)) * 100) / 100} reservado(s)
                </p>
            )}
            {isFractionable(r.p) && (
                <p className="text-[11px] font-semibold text-primary-700">
                    {r.p.looseQuantity ? `+ ${r.p.looseQuantity} ${r.p.fractionUnit}` : `${perPack(r.p)} ${r.p.fractionUnit}/${r.p.unit}`}
                </p>
            )}
        </div>
    );

    return (
        <div className="space-y-5">
            <PageHeader title="Produtos em estoque" subtitle="Consulte, filtre e mantenha o inventário do almoxarifado." icon={<IconBox />}
                actions={isAdmin && <>
                    <Button variant="outline" onClick={() => setRevisandoDuplicados(true)}>Revisar duplicados</Button>
                    <Button variant="outline" onClick={() => setPadronizando(true)}>Padronizar unidades</Button>
                    <Button variant="outline" onClick={() => setSugerindoApelidos(true)} data-testid="sugerir-apelidos">Sugerir apelidos</Button>
                    <Button variant="outline" onClick={() => setIsCategoryModalOpen(true)}>Categorias</Button>
                    <Button icon={<IconPlus className="h-4 w-4" />} onClick={() => { setEditingProduct(undefined); setIsModalOpen(true); }}>Novo produto</Button>
                </>} />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard title="Valor em estoque" value={brl(hasFilters ? totals.filteredValue : totals.grandValue)} description={hasFilters ? `Filtro atual · total geral ${brl(totals.grandValue)}` : 'Custo médio ponderado'} icon={<IconBox />} />
                <StatCard title="Com estoque" value={counts.in} description="Produtos disponíveis" icon={<IconArrowUp />} tone="emerald" onClick={() => setStockFilter('in')} />
                <StatCard title="Estoque baixo" value={counts.low} description={`No ponto de reposição (geral: ${threshold})`} icon={<IconAlert />} tone="amber" onClick={() => setStockFilter('low')} />
                <StatCard title="Sem estoque" value={counts.out} description="Zerados" icon={<IconArrowDown />} tone="rose" onClick={() => setStockFilter('out')} />
            </div>

            <Card className="p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-6 flex gap-2">
                        <Input containerClassName="flex-1" placeholder="Buscar por nome, descrição, referência ou código de barras..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} aria-label="Buscar produto" />
                        <Button variant="outline" icon={<IconCamera className="h-4 w-4" />} onClick={() => setScanner(true)} aria-label="Buscar lendo o código de barras com a câmera" title="Ler código de barras com a câmera" />
                    </div>
                    <CameraScanner open={scanner} onClose={() => setScanner(false)} alvo="barras" title="Buscar produto pelo código de barras" onResult={(c) => setSearch(c)} />
                    <Select containerClassName="md:col-span-3" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoria">
                        <option value="all">Todas as categorias ({rows.length})</option>
                        {[...categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((c) => <option key={c.id} value={c.id}>{c.name} ({categoryCounts.get(c.id) || 0})</option>)}
                    </Select>
                    <Select containerClassName="md:col-span-3" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenação">
                        <option value="name">Ordenar: nome (A–Z)</option>
                        <option value="category">Ordenar: categoria</option>
                        <option value="stock-asc">Ordenar: menor estoque</option>
                        <option value="stock-desc">Ordenar: maior estoque</option>
                        <option value="value-desc">Ordenar: maior valor</option>
                    </Select>
                </div>
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-3 gap-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Estoque:</span>
                    <Segmented value={stockFilter} onChange={setStockFilter} className="overflow-x-auto" options={[
                        { value: 'all', label: <>Todos <span className="ml-1 text-xs opacity-60">{counts.all}</span></> },
                        { value: 'in', label: <>Com estoque <span className="ml-1 text-xs opacity-60">{counts.in}</span></> },
                        { value: 'low', label: <>Baixo <span className="ml-1 text-xs opacity-60">{counts.low}</span></> },
                        { value: 'out', label: <>Sem estoque <span className="ml-1 text-xs opacity-60">{counts.out}</span></> },
                    ]} />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 sm:ml-2">Nota fiscal:</span>
                    <Segmented value={notaFiltro} onChange={setNotaFiltro} className="overflow-x-auto" options={[
                        { value: 'all', label: 'Todos' },
                        { value: 'com', label: <>Com nota <span className="ml-1 text-xs opacity-60">{byCategory.filter((r) => r.notas > 0).length}</span></> },
                        { value: 'sem', label: <>Sem nota <span className="ml-1 text-xs opacity-60">{byCategory.filter((r) => r.notas === 0).length}</span></> },
                    ]} />
                    {storageLocations.length > 0 && (
                        <Select value={localFiltro} onChange={(e) => setLocalFiltro(e.target.value)} aria-label="Local de armazenamento" containerClassName="sm:w-56" data-testid="filtro-local">
                            <option value="all">Todos os locais</option>
                            <option value="sem">Sem localização ({rows.filter((r) => !r.p.storageLocation).length})</option>
                            {storageLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </Select>
                    )}
                    <label className="flex items-center gap-2 text-sm text-gray-700 whitespace-nowrap">
                        <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={semFoto} onChange={(e) => setSemFoto(e.target.checked)} />
                        Só sem foto <span className="text-xs text-gray-400">({rows.filter((r) => !r.p.photo?.url).length})</span>
                    </label>
                    <div className="flex items-center gap-3 sm:ml-auto">
                        {hasFilters && <button onClick={clear} className="text-xs font-semibold text-primary-700 hover:underline">Limpar filtros</button>}
                        <div className="inline-flex rounded-lg border border-gray-200 bg-white/70 p-0.5" role="group" aria-label="Forma de exibir os produtos">
                            {([['cartoes', 'Cartões', '▦'], ['lista', 'Lista', '☰']] as const).map(([k, rot, ic]) => (
                                <button key={k} type="button" data-testid={`modo-${k}`} aria-pressed={modo === k} onClick={() => trocarModo(k)}
                                    className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition-colors', modo === k ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100')}>
                                    <span aria-hidden="true">{ic}</span> {rot}
                                </button>
                            ))}
                        </div>
                        <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={exportCsv} disabled={!filtered.length}>Exportar</Button>
                    </div>
                </div>
            </Card>

            <Card>
                {filtered.length === 0 ? (
                    <EmptyState title="Nenhum produto encontrado" description="Ajuste a busca ou os filtros." action={hasFilters ? <Button variant="outline" onClick={clear}>Limpar filtros</Button> : undefined} />
                ) : (
                    <>
                        {modo === 'cartoes' && (
                            <div className="stagger grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 sm:gap-4 sm:p-4 lg:grid-cols-4 xl:grid-cols-5" data-testid="produtos-cartoes">
                                {pg.pageItems.map((r) => {
                                    const meta = (r.p as any).idealStock > 0 ? (r.p as any).idealStock : Math.max((r.p.reorderPoint ?? threshold - 1) * 3, 1);
                                    const pct = Math.max(r.eq > 0 ? 4 : 0, Math.min(100, Math.round((r.eq / meta) * 100)));
                                    return (
                                        <article key={r.p.id} className={cn('group spotlight lift flex flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white/80 shadow-sm', r.status === 'out' && 'opacity-85')}>
                                            <div className="relative aspect-square overflow-hidden bg-white">
                                                <ImagemCartao p={r.p} categoria={r.categoryName} />
                                                <span className={cn('absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase shadow-sm glass-blur', r.status === 'out' ? 'bg-rose-600/90 text-white' : r.status === 'low' ? 'bg-amber-400/95 text-amber-950' : 'bg-emerald-600/90 text-white')}>
                                                    {r.status === 'out' ? 'Sem estoque' : r.status === 'low' ? 'Baixo' : 'Em estoque'}
                                                </span>
                                                {r.notas === 0 && <span className="absolute right-2 top-2 rounded-full bg-amber-300/95 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950" title="Nenhuma nota fiscal de entrada cita este produto">Sem nota</span>}
                                            </div>
                                            <div className="flex flex-1 flex-col gap-1.5 p-3">
                                                <p className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-gray-900" title={r.p.name}>{r.p.name}</p>
                                                <p className="truncate text-xs text-gray-500">{r.categoryName}{r.p.storageLocation && nomeLocal(r.p.storageLocation) ? ` · 📍 ${nomeLocal(r.p.storageLocation)}` : ''}</p>
                                                <div>
                                                    <div className="flex items-baseline justify-between">
                                                        <span><span className={cn('text-lg font-black tabular-nums', r.status === 'out' ? 'text-rose-600' : r.status === 'low' ? 'text-amber-600' : 'text-gray-900')}>{r.p.quantity.toLocaleString('pt-BR')}</span> <span className="text-xs font-semibold uppercase text-gray-500">{r.p.unit}</span></span>
                                                        <span className="text-xs tabular-nums text-gray-500">{brl(r.avg)}</span>
                                                    </div>
                                                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`Nível de estoque: ${pct}% da meta`}>
                                                        <div className={cn('h-full rounded-full transition-all duration-700', r.status === 'out' ? 'bg-rose-500' : r.status === 'low' ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
                                                    </div>
                                                </div>
                                                <div className="mt-auto flex items-center justify-between pt-1">
                                                    <span className="font-mono text-[10px] text-gray-400">REF {shortId(r.p.id)}</span>
                                                    <Actions p={r.p} />
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}

                        {/* Desktop / tablet: tabela */}
                        <div className={cn('overflow-x-auto', modo === 'cartoes' ? 'hidden' : 'hidden md:block')}>
                            <table className="table-base">
                                <thead>
                                    <tr>
                                        <th>Produto</th>
                                        <th className="w-44">Categoria</th>
                                        <th className="w-36 !text-right">Estoque</th>
                                        <th className="w-32">Situação</th>
                                        <th className="w-32 !text-right whitespace-nowrap">Custo médio</th>
                                        <th className="w-32 !text-right">Valor total</th>
                                        <th className="w-28 !text-right">Ações</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pg.pageItems.map((r) => (
                                        <tr key={r.p.id} className={cn(r.status === 'out' && 'opacity-80')}>
                                            <td className="!py-2.5">
                                                <div className="flex items-center gap-3">
                                                <Miniatura p={r.p} />
                                                <div className="min-w-0">
                                                <p className="font-semibold text-gray-900 break-words">{r.p.name}{r.notas === 0 && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-amber-800" title="Nenhuma nota fiscal de entrada cita este produto">Sem nota</span>}</p>
                                                <p className="text-xs text-gray-500 break-words">
                                                    <span className="font-mono">REF {shortId(r.p.id)}</span>
                                                    {r.p.description && r.p.description !== r.p.name && <> · {r.p.description}</>}
                                                </p>
                                                {r.p.aliases && r.p.aliases.length > 0 && <p className="text-xs text-gray-500 break-words" data-testid="apelidos-do-produto">também: {r.p.aliases.join(' · ')}</p>}
                                                {r.p.storageLocation && nomeLocal(r.p.storageLocation) && <p className="text-xs font-semibold text-primary-700" data-testid="local-do-produto">📍 {nomeLocal(r.p.storageLocation)}</p>}
                                                </div>
                                                </div>
                                            </td>
                                            <td className="text-sm text-gray-600">{r.categoryName}</td>
                                            <td><StockCell r={r} /></td>
                                            <td><StatusBadge status={r.status} /></td>
                                            <td className="text-right tabular-nums text-gray-700">{brl(r.avg)}</td>
                                            <td className="text-right tabular-nums font-semibold text-gray-900">{brl(r.value)}</td>
                                            <td><Actions p={r.p} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Celular: lista compacta */}
                        <ul className={cn('divide-y divide-gray-100', modo === 'cartoes' ? 'hidden' : 'md:hidden')}>
                            {pg.pageItems.map((r) => (
                                <li key={r.p.id} className="flex items-start gap-3 px-4 py-3">
                                    <Miniatura p={r.p} />
                                    <span className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', r.status === 'out' ? 'bg-rose-500' : r.status === 'low' ? 'bg-amber-500' : 'bg-emerald-500')} aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-900 break-words">{r.p.name}{r.notas === 0 && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-amber-800" title="Nenhuma nota fiscal de entrada cita este produto">Sem nota</span>}</p>
                                        <p className="text-xs text-gray-500">{r.categoryName} · {brl(r.avg)} · <span className="font-mono">{shortId(r.p.id)}</span></p>
                                        {r.p.storageLocation && nomeLocal(r.p.storageLocation) && <p className="text-xs font-semibold text-primary-700">📍 {nomeLocal(r.p.storageLocation)}</p>}
                                        <div className="mt-1"><Actions p={r.p} /></div>
                                    </div>
                                    <StockCell r={r} />
                                </li>
                            ))}
                        </ul>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-gray-100 px-4">
                            <label className="flex items-center gap-2 pt-3 sm:pt-0 text-xs text-gray-500">
                                Itens por página
                                <select className="field !w-auto !py-1" value={perPage} onChange={(e) => setPerPage(Number(e.target.value))}>
                                    {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n}</option>)}
                                </select>
                            </label>
                            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                            {pg.totalPages <= 1 && <p className="py-3 text-sm text-gray-500">{filtered.length} produto(s)</p>}
                        </div>
                    </>
                )}
            </Card>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingProduct ? 'Editar produto' : 'Novo produto'} size="lg">
                {isModalOpen && <ProductForm product={editingProduct} categories={categories} products={products} onSave={handleSave} onCancel={() => setIsModalOpen(false)} onMerged={() => setIsModalOpen(false)} />}
            </Modal>
            <DuplicatesModal isOpen={revisandoDuplicados} onClose={() => setRevisandoDuplicados(false)} onDone={() => refresh(['products', 'productEntries', 'orders'] as any)} />
            <AliasReviewModal isOpen={sugerindoApelidos} onClose={() => setSugerindoApelidos(false)} onDone={() => refresh(['products'] as any)} />
            <UnitsCleanupModal isOpen={padronizando} onClose={() => setPadronizando(false)} onDone={() => refresh(['products'] as any)} />
            <CategoryManagerModal isOpen={isCategoryModalOpen} onClose={() => setIsCategoryModalOpen(false)} categories={categories} addCategory={addCategory} updateCategory={updateCategory} deleteCategory={deleteCategory} />
            <ProductHistoryModal product={historyProduct} isOpen={isHistoryModalOpen} onClose={() => setIsHistoryModalOpen(false)} productEntries={productEntries} suppliers={suppliers} onViewKardex={onViewKardex} />
            <DeleteConfirmationModal product={deletingProduct} onClose={() => setDeletingProduct(null)} onConfirm={async (id) => { await deleteProduct(id); }} />
        </div>
    );
};

export default Products;
