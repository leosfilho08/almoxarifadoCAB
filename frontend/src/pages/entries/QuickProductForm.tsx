/** Cadastro rápido de produto sem sair da nota (com aviso de duplicado e fração). */

import toast from 'react-hot-toast';
import React, { useState, useRef } from 'react';
import { Product, Category } from '../../types';
import { SearchSelect } from '../../components/ui/SearchSelect';
import { SimilarProductsWarning } from '../../components/SimilarProductsWarning';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { unidadesComAtual } from '../../constants';

import { FractionFields } from '../../components/FractionFields';
import { StorageLocationSelect } from '../../components/StorageLocationSelect';
import { AliasEditor } from '../../components/AliasEditor';

export const QuickProductForm: React.FC<{
    categories: Category[];
    products?: Product[];
    onSave: (productData: {
        name: string;
        description: string;
        category: Category;
        unit: string;
        price: number;
        quantity: number;
        fractionUnit?: string;
        unitsPerPack?: number;
        storageLocation?: string;
        aliases?: string[];
        details?: string;
    }) => Promise<void>;
    onCancel: () => void;
}> = ({ categories, products = [], onSave, onCancel }) => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('');
    const [unit, setUnit] = useState('Unidade');
    const [price, setPrice] = useState(0);
    const [quantity, setQuantity] = useState(1);
    // Retirada e compra fracionadas (ex.: unidade Quilo com fração Grama)
    const [allowFraction, setAllowFraction] = useState(false);
    const [fractionUnit, setFractionUnit] = useState('');
    const [unitsPerPack, setUnitsPerPack] = useState(1);
    const [storageLocation, setStorageLocation] = useState('');
    const [aliases, setAliases] = useState<string[]>([]);
    const [details, setDetails] = useState('');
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
            await onSave({ name, description, category: selectedCategory, unit, price, quantity, fractionUnit: allowFraction ? fractionUnit : '', unitsPerPack: allowFraction ? unitsPerPack : 1, storageLocation, aliases, details: details.trim() });
            
            if (closeAfterSave) {
                onCancel();
            } else {
                // Limpa campos para novo cadastro, mantendo Categoria e Unidade (geralmente repetidos)
                setName('');
                setDescription('');
                setAliases([]);
                setDetails('');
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
                <div className="bg-green-100 text-green-800 p-3 rounded-md text-center text-sm font-semibold animate-pulse border border-green-200">
                    {successMsg}
                </div>
            )}
            
            <div className="grid grid-cols-1 gap-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                     <Input ref={nameInputRef} label="Nome do Produto" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} placeholder="Ex: Caneta Azul" />
                     <SearchSelect
                        label="Categoria" required disabled={isSaving}
                        value={category} onChange={setCategory}
                        options={categories.map(cat => ({ value: cat.name, label: cat.name }))}
                        placeholder="Selecione uma categoria"
                        searchPlaceholder="Buscar categoria..."
                        emptyText="Nenhuma categoria com esse nome."
                     />
                </div>

                {name.trim().length >= 4 && <SimilarProductsWarning name={name} products={products} />}

                <Input label="Descrição" value={description} onChange={e => setDescription(e.target.value)} required disabled={isSaving} placeholder="Ex: Caixa com 50 unidades" />

                <AliasEditor name={name} value={aliases} onChange={setAliases} disabled={isSaving} />

                <div>
                    <label className="mb-1 block text-sm font-semibold text-gray-700">Detalhes para quem pede <span className="font-normal text-gray-400">(opcional)</span></label>
                    <textarea value={details} onChange={e => setDetails(e.target.value)} disabled={isSaving} maxLength={800} rows={2}
                        placeholder="Marca, tamanho, cor, para que serve… (aparece para o solicitante em “Ver detalhes”)"
                        className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none" />
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                     <Input label="Qtd. na Entrada" type="number" value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} required min="1" disabled={isSaving} />
                     <Select label="Unidade" value={unit} onChange={e => setUnit(e.target.value)} required disabled={isSaving}>
                        {unidadesComAtual(unit).map(uom => <option key={uom} value={uom}>{uom}</option>)}
                    </Select>
                     <Input label="Preço de Custo (R$)" type="number" value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} required min="0" step="0.0001" disabled={isSaving}
                        hint={allowFraction && fractionUnit ? `Preço por ${unit} (a compra pode ser lançada em ${fractionUnit})` : undefined} />
                </div>

                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 space-y-3">
                    <label className="flex items-start gap-3 cursor-pointer select-none">
                        <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={allowFraction} onChange={e => setAllowFraction(e.target.checked)} disabled={isSaving} />
                        <span>
                            <span className="block font-bold text-gray-900">Permitir fração (compra e retirada)</span>
                            <span className="block text-xs text-gray-500">Para produtos vendidos por peso, volume ou metragem, ou quando o setor retira só uma parte da embalagem — folhas de um pacote, metros de um rolo, gramas de um quilo, unidades de uma caixa.</span>
                        </span>
                    </label>
                    {allowFraction && (
                        <FractionFields unit={unit} price={price} disabled={isSaving}
                            fractionUnit={fractionUnit} unitsPerPack={unitsPerPack}
                            onFractionUnit={setFractionUnit} onUnitsPerPack={setUnitsPerPack} />
                    )}
                </div>

                <StorageLocationSelect label="Onde guardar (opcional)" value={storageLocation} onChange={setStorageLocation} disabled={isSaving} />

                <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                    O produto é cadastrado agora e já entra na lista desta nota, <b>mas o estoque só é somado quando você salvar a nota fiscal</b>. Até lá, dá para editar a quantidade e o preço na lista, ou remover o item.
                </p>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t border-gray-100 mt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving} className="sm:w-auto w-full">Cancelar</Button>
                <Button 
                    type="button" 
                    variant="secondary" 
                    className="bg-primary-600 text-white hover:bg-primary-600 focus:ring-primary-500 border-transparent sm:w-auto w-full"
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
