/** Formulário de cadastro e edição de produto. */

import React, { useState } from 'react';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { MergeProductsModal } from '../../components/MergeProductsModal';
import { FractionFields } from '../../components/FractionFields';
import { SimilarProductsWarning } from '../../components/SimilarProductsWarning';
import { ProductPhotoEditor } from '../../components/ProductPhotoEditor';
import { AliasEditor } from '../../components/AliasEditor';
import { Product, Category } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { unidadesComAtual } from '../../constants';
import { isFractionable } from '../../lib/units';
import toast from 'react-hot-toast';
import { StorageLocationSelect } from '../../components/StorageLocationSelect';

export const ProductForm: React.FC<{ product?: Product; categories: Category[]; products?: Product[]; onSave: (product: any) => Promise<void>; onCancel: () => void; onMerged?: () => void; }> = ({ product, categories, products = [], onSave, onCancel, onMerged }) => {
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
