/** Formulário de lançamento de nota/cupom: chave de acesso, itens, cálculo fracionado e conferência. */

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
import { PageHeader } from '../../components/ui/Common';
import { montarItensParaSalvar } from '../../lib/entryItems';
import { CompraRapidaPanel } from '../../components/CompraRapidaPanel';
import { consumoVazio, marcarTodos, erroConsumo, consumoParaEnviar, qtdConsumo } from '../../lib/consumoDireto';
import { ConsumoDiretoPanel } from '../../components/ConsumoDiretoPanel';
import type { ConsumoDireto } from '../../types';
import { ultimaNotaDoFornecedor, itensParaRepetir, produtosDoFornecedor } from '../../lib/lastSupplierEntry';
import { saveEntryDraft, deleteEntryDraft } from '../../lib/api';
import { paraRascunho, semConteudo, itensDoRascunho, conferirTotal, EstadoNota } from '../../lib/entryDraft';
import { useConfirm } from '../../components/ui/ConfirmProvider';
import { CameraScanner } from '../../components/CameraScanner';
import { IconFile, IconCamera } from '../../components/ui/Icons';
import { StorageLocationSelect, useStorageName } from '../../components/StorageLocationSelect';

import { TrashIcon, SearchIcon, FilterIcon, ChevronDownIcon, EditIcon, XMarkIcon, PackageIcon, ArrowLeftIcon, DocumentArrowUpIcon } from './icons';
import { PaginatedEntryItemsTable } from './EntryItemsTable';
import { QuickProductForm } from './QuickProductForm';
import { BulkAddModal } from './BulkAddModal';
import { DeleteEntryConfirmationModal } from './DeleteEntryModal';
import { InconsistencyReportModal } from './XmlImportReview';

export const ProductEntryForm: React.FC<{
    entry?: ProductEntry;
    /** Rascunho a continuar (nota nova começada antes e não concluída). */
    draft?: any;
    /** Devolve false quando a nota NÃO foi salva (ex.: número repetido): o rascunho então é mantido. */
    onSave: (entry: any) => Promise<boolean | void>;
    onCancel: () => void;
    /** Abre já no modo "Compra rápida" (nota nova). */
    rapidaInicial?: boolean;
}> = ({ entry, draft, onSave, onCancel, rapidaInicial }) => {
    const confirmar = useConfirm();
    const { user } = useAuth();
    const { suppliers, products, categories, addProduct, users, productEntries, sectors } = useData();
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
    const [notes, setNotes] = useState('');
    const [items, setItems] = useState<ProductEntryItem[]>([]);
    const [discount, setDiscount] = useState(0);
    const [consumo, setConsumo] = useState<ConsumoDireto>(consumoVazio());   // "uso e consumo": quem consumiu os itens marcados
    const [isSaving, setIsSaving] = useState(false);
    // Compra rápida: já sai para um setor/pessoa; nota e fornecedor opcionais
    const [rapida, setRapida] = useState<boolean>(!!(entry as any)?.compraRapida || !!draft?.compraRapida || !!rapidaInicial);
    // Documento fiscal de origem (cupom/NF-e lidos pela chave de acesso)
    const [accessKey, setAccessKey] = useState('');
    const [documentType, setDocumentType] = useState<'NF-e' | 'NFC-e' | 'Cupom' | 'Manual'>('Manual');
    const [documentTotal, setDocumentTotal] = useState<number | ''>('');   // total impresso no cupom (conferência)
    const [barcode, setBarcode] = useState('');
    const [currentItemUnitType, setCurrentItemUnitType] = useState<'pack' | 'fraction'>('pack');
    const [cnpjParaCadastrar, setCnpjParaCadastrar] = useState('');   // CNPJ do cupom sem fornecedor cadastrado
    const [camera, setCamera] = useState(false);
    const [dicaPreco, setDicaPreco] = useState('');
    
    // Controle de "Páginas" do formulário
    const [showNewProductForm, setShowNewProductForm] = useState(false);
    const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
    
    // Refs para o lançamento só pelo teclado: produto → Enter → quantidade → Enter → custo → Enter → adiciona
    const productSelectRef = useRef<any>(null);
    const quantityRef = useRef<HTMLInputElement>(null);
    const priceRef = useRef<HTMLInputElement>(null);
    const barcodeRef = useRef<HTMLInputElement>(null);
    /** Leva o foco a um campo e já seleciona o conteúdo (digitar substitui o valor). */
    const focar = (el: HTMLInputElement | null) => { if (!el) return; el.focus(); el.select?.(); };

    useEffect(() => {
        if (entry) {
            setInvoiceNumber(entry.invoiceNumber);
            setSupplierId(entry.supplierId.id);
            setIssueDate(new Date(entry.issueDate).toISOString().split('T')[0]);
            setNotes(entry.notes || '');
            setItems(entry.items);
            setDiscount(entry.discount || 0);
            setConsumo(entry.consumo ? { sectorId: String(entry.consumo.sectorId?.id || entry.consumo.sectorId || ''), responsavel: entry.consumo.responsavel || '', motivo: entry.consumo.motivo || '', data: entry.consumo.data ? new Date(entry.consumo.data).toISOString().split('T')[0] : '' } : consumoVazio());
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
            setConsumo(consumoVazio());
            setAccessKey('');
            setDocumentType('Manual');
            setDocumentTotal('');
        }
    }, [entry]);

    const [currentItemId, setCurrentItemId] = useState('');
    const [currentItemLocation, setCurrentItemLocation] = useState('');   // onde o item será guardado (opcional)
    const [currentItemQuantity, setCurrentItemQuantity] = useState(1);
    const [currentItemPrice, setCurrentItemPrice] = useState(0);

    // ── Rascunho: o que já foi preenchido fica guardado no servidor, sozinho ───────────────
    const draftIdRef = useRef<string | undefined>(draft?.id);
    const bloqueioRef = useRef(false);                 // true quando a nota foi salva/descartada: não grava mais rascunho
    const filaRef = useRef<Promise<unknown>>(Promise.resolve());
    const ultimoGravado = useRef('');
    const [rascunhoInfo, setRascunhoInfo] = useState<{ estado: 'salvando' | 'salvo' | 'erro'; em?: Date } | null>(draft ? { estado: 'salvo', em: new Date(draft.updatedAt) } : null);

    // Retomar um rascunho: preenche o formulário (roda depois do efeito que limpa os campos)
    useEffect(() => {
        if (!draft || entry) return;
        const { itens, perdidos } = itensDoRascunho(draft, products);
        const idForn = draft.supplierId?.id || draft.supplierId || '';
        setInvoiceNumber(draft.invoiceNumber || ''); setSupplierId(idForn);
        setIssueDate(draft.issueDate || new Date().toISOString().split('T')[0]);
        setNotes(draft.notes || ''); setDiscount(draft.discount || 0);
        setAccessKey(draft.accessKey || ''); setDocumentType(draft.documentType || 'Manual');
        setDocumentTotal(draft.documentTotal ?? ''); setItems(itens); setRapida(!!draft.compraRapida);
        if (draft.consumo) setConsumo({ sectorId: String(draft.consumo.sectorId?.id || draft.consumo.sectorId || ''), responsavel: draft.consumo.responsavel || '', motivo: draft.consumo.motivo || '', data: draft.consumo.data || '' });
        ultimoGravado.current = JSON.stringify(paraRascunho({ invoiceNumber: draft.invoiceNumber || '', supplierId: idForn, issueDate: draft.issueDate || '', notes: draft.notes || '', discount: draft.discount || 0, documentTotal: draft.documentTotal ?? '', accessKey: draft.accessKey || '', documentType: draft.documentType || 'Manual', items: itens } as EstadoNota));
        if (perdidos) toast(`${perdidos} produto(s) do rascunho não existem mais ou foram desativados e ficaram de fora.`, { icon: '⚠️', duration: 7000 });
    }, [draft?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const estadoNota: EstadoNota = { invoiceNumber, supplierId, issueDate, notes, discount, documentTotal, accessKey, documentType, items: items as any, consumo, compraRapida: rapida };
    // Compra rápida: todo item é de consumo direto (sem escolha item a item)
    useEffect(() => { if (rapida && items.some((i: any) => i.destino !== 'consumo')) setItems((a) => a.map((i: any) => ({ ...i, destino: 'consumo' })) as any); }, [rapida, items]);
    const pessoas = useMemo(() => Array.from(new Set((users || []).map((u: any) => u.name).filter(Boolean))).sort((a: any, b: any) => a.localeCompare(b, 'pt-BR')) as string[], [users]);
    const estadoRef = useRef(estadoNota); estadoRef.current = estadoNota;
    const chaveDoEstado = JSON.stringify(paraRascunho(estadoNota));

    /** Grava (em fila: nunca duas gravações ao mesmo tempo, para não criar rascunho repetido). */
    const gravarRascunho = (keepalive = false) => {
        if (entry) return Promise.resolve();     // editar nota já salva não gera rascunho
        filaRef.current = filaRef.current.then(async () => {
            if (bloqueioRef.current) return;
            const agora = estadoRef.current; const payload = paraRascunho(agora); const json = JSON.stringify(payload);
            if (json === ultimoGravado.current) return;
            try {
                if (semConteudo(agora)) {            // esvaziou o formulário: o rascunho some
                    if (draftIdRef.current) { await deleteEntryDraft(draftIdRef.current, keepalive); draftIdRef.current = undefined; setRascunhoInfo(null); }
                    ultimoGravado.current = json; return;
                }
                setRascunhoInfo((r) => ({ estado: 'salvando', em: r?.em }));
                const r = await saveEntryDraft(draftIdRef.current, payload, keepalive);
                if (r?.id) draftIdRef.current = r.id;
                ultimoGravado.current = json;
                setRascunhoInfo({ estado: 'salvo', em: new Date() });
            } catch (e: any) {
                if (e?.status === 404) { draftIdRef.current = undefined; ultimoGravado.current = ''; }   // foi excluído em outro lugar: recria na próxima
                setRascunhoInfo({ estado: 'erro' });
            }
        }).catch(() => undefined);
        return filaRef.current;
    };
    // 1,5 s depois da última alteração
    useEffect(() => {
        if (entry) return;
        const t = window.setTimeout(() => { gravarRascunho(); }, 1500);
        return () => window.clearTimeout(t);
    }, [chaveDoEstado]); // eslint-disable-line react-hooks/exhaustive-deps
    // Saiu da tela (voltar, trocar de menu) ou fechou a aba: grava na hora o que faltava
    useEffect(() => {
        const aoSair = () => { gravarRascunho(true); };
        window.addEventListener('pagehide', aoSair);
        return () => { window.removeEventListener('pagehide', aoSair); aoSair(); };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const descartarRascunho = async () => {
        if (!(await confirmar({ title: 'Descartar rascunho', message: 'Apagar tudo o que foi preenchido nesta nota? Não dá para desfazer.', confirmLabel: 'Descartar' }))) return;
        bloqueioRef.current = true;
        if (draftIdRef.current) await deleteEntryDraft(draftIdRef.current).catch(() => undefined);
        toast.success('Rascunho descartado.');
        onCancel();
    };
    const cancelar = () => {
        if (!entry && !semConteudo(estadoRef.current)) toast.success('Nota guardada em Rascunhos — continue quando quiser.');
        onCancel();
    };

    // Histórico do fornecedor escolhido: preço da última compra, para preencher sozinho
    const historicoFornecedor = useMemo(() => (supplierId ? produtosDoFornecedor(productEntries || [], supplierId, entry?.id) : new Map()), [productEntries, supplierId, entry?.id]);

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
        keywords: `${p.description} ${(p.aliases || []).join(' ')} ${p.barcode || ''}`,
    })), [availableProducts]);

    // Calcular totais
    /** Converte a quantidade do item para a unidade de estoque (339 g → 0,339 kg). */
    const emUnidadeDeEstoque = (item: { quantity: number; unitType?: string; productId: Product }) =>
        item.unitType === 'fraction' && isFractionable(item.productId)
            ? item.quantity / perPack(item.productId)
            : item.quantity;

    const subtotal = useMemo(() => {
        return Math.round(items.reduce((acc, item) => acc + emUnidadeDeEstoque(item as any) * item.price, 0) * 100) / 100;
    }, [items]);

    const totalValue = useMemo(() => {
        return Math.max(0, subtotal - discount);
    }, [subtotal, discount]);

    const conferencia = conferirTotal(totalValue, documentTotal);

    const handleProductSelect = (productId: string) => {
        setCurrentItemId(productId);
        const product = products.find(p => p.id === productId);
        setCurrentItemLocation(product?.storageLocation || '');   // já vem o local atual do produto; dá para trocar
        const anterior = historicoFornecedor.get(productId);
        // Com fornecedor escolhido, o preço vem da última compra DELE (é o mais provável); senão, o custo do cadastro
        setCurrentItemPrice(anterior?.price ?? product?.price ?? 0);
        setCurrentItemUnitType(anterior?.unitType === 'fraction' && product && isFractionable(product) ? 'fraction' : 'pack');
        setDicaPreco(anterior ? `Última compra deste fornecedor: ${Number(anterior.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })} em ${new Date(anterior.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}` : '');
        // Depois de escolher o produto, o próximo passo é a quantidade
        // (espera o SearchSelect devolver o foco para ele mesmo, e então assume)
        if (productId) window.setTimeout(() => focar(quantityRef.current), 40);
    };

    const produtoAtual = products.find(p => p.id === currentItemId);
    // Prévia do cálculo: 339 Grama × R$ 29,50/Quilo = R$ 10,00
    const previaItem = useMemo(() => {
        if (!produtoAtual || !currentItemQuantity) return null;
        const equivalente = currentItemUnitType === 'fraction' && isFractionable(produtoAtual)
            ? currentItemQuantity / perPack(produtoAtual)
            : currentItemQuantity;
        return {
            equivalente,
            total: Math.round(equivalente * (currentItemPrice || 0) * 100) / 100,
            unidadeDigitada: currentItemUnitType === 'fraction' ? produtoAtual.fractionUnit : produtoAtual.unit,
        };
    }, [produtoAtual, currentItemQuantity, currentItemPrice, currentItemUnitType]);

    /** Código de barras (digitado, bipado ou lido pela câmera) → seleciona o produto. */
    const buscarPorCodigo = async (codigo: string) => {
        const code = (codigo || '').trim();
        if (!code) return;
        try {
            const prod = await findProductByBarcode(code);
            handleProductSelect(prod.id);
            setBarcode('');
            toast.success(`${prod.name} selecionado — informe a quantidade.`);
        } catch (err: any) {
            toast.error(err.message || 'Produto não encontrado pelo código de barras.');
        }
    };

    const handleAddItem = () => {
        if (!currentItemId) { toast.error('Escolha o produto antes de adicionar.'); productSelectRef.current?.focus(); return; }
        if (!currentItemQuantity || currentItemQuantity <= 0) { toast.error('Informe uma quantidade maior que zero.'); focar(quantityRef.current); return; }
        const product = products.find(p => p.id === currentItemId);
        if (product) {
            setItems([...items, { productId: product, quantity: currentItemQuantity, price: currentItemPrice, unitType: currentItemUnitType, ...(currentItemLocation ? { storageLocationId: currentItemLocation } : {}) }]);
        }
        // Reset campos
        setCurrentItemId('');
        setCurrentItemLocation('');
        setCurrentItemQuantity(1);
        setCurrentItemPrice(0);
        setCurrentItemUnitType('pack');
        setDicaPreco('');
        
        // Retorna o foco para o select de produtos para digitação rápida do próximo item
        if (productSelectRef.current) {
            productSelectRef.current.focus();
        }
    };
    
    // Enter na quantidade vai para o custo; Enter no custo adiciona o item (e volta para o produto)
    const handleQuantityKeyDown = (e: React.KeyboardEvent) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();               // evita salvar a nota inteira sem querer
        if (e.ctrlKey || e.metaKey) { handleAddItem(); return; }   // Ctrl+Enter: adiciona direto
        focar(priceRef.current);
    };
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault(); // Evita submit do formulário principal
            handleAddItem();
        }
    };

    // Atalhos do lançamento: Alt+B leitor de código de barras · Alt+P buscar produto
    useEffect(() => {
        const atalho = (e: KeyboardEvent) => {
            if (!e.altKey || e.ctrlKey || e.metaKey) return;
            const k = e.key.toLowerCase();
            if (k === 'b') { e.preventDefault(); focar(barcodeRef.current); }
            else if (k === 'p') { e.preventDefault(); productSelectRef.current?.focus(); productSelectRef.current?.open?.(); }
        };
        window.addEventListener('keydown', atalho);
        return () => window.removeEventListener('keydown', atalho);
    }, []);
    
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
        fractionUnit?: string;
        unitsPerPack?: number;
        storageLocation?: string;
        aliases?: string[];
        details?: string;
    }) => {
        const newProduct = await addProduct({ 
            name: productData.name,
            description: productData.description,
            category: productData.category.id,
            unit: productData.unit,
            price: productData.price,
            fractionUnit: (productData as any).fractionUnit || '',
            unitsPerPack: (productData as any).unitsPerPack || 1,
            storageLocation: productData.storageLocation || '',
            aliases: productData.aliases || [],
            details: productData.details || '',
            quantity: 0, // Novo produto começa com estoque zero; entra pela nota fiscal
        });
        if (newProduct) {
            setItems(prev => [...prev, { 
                productId: newProduct, 
                // A quantidade aqui é a que será ADICIONADA nesta entrada.
                quantity: productData.quantity, 
                // O preço aqui é o preço de CUSTO nesta entrada.
                price: productData.price || 0,
                ...(productData.storageLocation ? { storageLocationId: productData.storageLocation } : {}),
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
        if ((!rapida && (!invoiceNumber || !supplierId)) || !issueDate || items.length === 0) {
            alert(rapida ? 'Informe a data e adicione pelo menos um item.' : 'Preencha todos os campos obrigatórios e adicione pelo menos um item.');
            return;
        }
        const itensFinais = rapida ? items.map((i: any) => ({ ...i, destino: 'consumo' })) : items;
        const faltaSetor = rapida && !consumo.sectorId ? 'Escolha o setor que recebeu o material.' : erroConsumo(itensFinais as any, consumo);
        if (faltaSetor) { toast.error(faltaSetor); return; }
        setIsSaving(true);
        try {
            const itemsWithIds = montarItensParaSalvar(itensFinais as any);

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
                consumo: consumoParaEnviar(itensFinais as any, consumo) ?? null,
                ...(rapida ? { compraRapida: true } : {}),
            };
            
            const entryData = entry 
                ? { ...entry, ...baseData, registeredByUserId: entry.registeredByUserId?.id || user!.id, supplierId: supplierId }
                : { ...baseData, registeredByUserId: user!.id };

            bloqueioRef.current = true;                      // enquanto salva, o rascunho não pode ser regravado
            let salvou: boolean | void;
            try { salvou = await onSave(entryData); } catch (e) { bloqueioRef.current = false; throw e; }
            if (salvou === false) bloqueioRef.current = false;   // não salvou (ex.: número repetido): o rascunho continua valendo
            else if (!entry && draftIdRef.current) { await deleteEntryDraft(draftIdRef.current).catch(() => undefined); draftIdRef.current = undefined; }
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
                        <h2 className="text-xl font-bold text-gray-800">Novo Produto</h2>
                        <p className="text-sm text-gray-500">Cadastre um novo produto para adicionar imediatamente à nota fiscal</p>
                    </div>
                     <Button variant="secondary" onClick={() => setShowNewProductForm(false)} className="flex items-center">
                        <ArrowLeftIcon />
                        Voltar para Nota Fiscal
                    </Button>
                </div>
                
                <QuickProductForm
                            categories={categories}
                            products={products}
                    onSave={handleSaveNewProduct}
                    onCancel={() => setShowNewProductForm(false)}
                />
            </Card>
        );
    }

    return (
        <div className="space-y-5 animate-fade-in">
            {/* Cabeçalho no padrão das demais telas */}
            <PageHeader
                title={entry ? (rapida ? 'Editar compra rápida' : 'Editar entrada') : (rapida ? 'Compra rápida' : 'Nova entrada')}
                subtitle={rapida ? 'Material comprado que já sai para um setor ou pessoa: nota e fornecedor são opcionais.' : entry ? 'Modificando o registro de uma nota fiscal existente.' : 'Registre a nota fiscal ou o cupom e adicione os itens ao estoque.'}
                icon={<IconFile />}
            />
            {!entry && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs" data-testid="status-rascunho">
                    <span className={rascunhoInfo?.estado === 'erro' ? 'font-bold text-rose-700' : 'font-semibold text-gray-600'}>
                        {rascunhoInfo?.estado === 'salvando' ? 'Salvando rascunho…'
                            : rascunhoInfo?.estado === 'erro' ? 'Não foi possível salvar o rascunho agora (confira a rede). Vou tentar de novo ao alterar algo.'
                            : rascunhoInfo?.estado === 'salvo' ? `✔ Rascunho salvo automaticamente${rascunhoInfo.em ? ` às ${rascunhoInfo.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}`
                            : 'Tudo o que você preencher fica salvo automaticamente em Rascunhos — pode sair e continuar depois.'}
                    </span>
                    {rascunhoInfo && rascunhoInfo.estado !== 'erro' && <button type="button" onClick={descartarRascunho} className="font-bold text-rose-600 hover:underline">Descartar rascunho</button>}
                </div>
            )}
            {!entry && (
                <div className="inline-flex overflow-hidden rounded-xl border border-gray-300 bg-white text-sm font-bold shadow-sm" role="group" aria-label="Tipo de lançamento" data-testid="modo-lancamento">
                    {([[false, 'Nota fiscal / cupom'], [true, '⚡ Compra rápida']] as const).map(([v, rot]) => (
                        <button key={String(v)} type="button" aria-pressed={rapida === v} onClick={() => setRapida(v)} data-testid={v ? 'modo-rapida' : 'modo-nota'}
                            className={`px-4 py-2 transition-colors ${rapida === v ? (v ? 'bg-amber-500 text-white' : 'bg-primary-600 text-white') : 'text-gray-600 hover:bg-gray-100'}`}>{rot}</button>
                    ))}
                </div>
            )}
            <Card className="!overflow-visible">
            <form onSubmit={handleSubmit} className="p-4 sm:p-6 lg:p-8">
                {/* Indicador de Progresso Visual no Topo */}
                <div className="hidden sm:flex justify-between items-center mb-10 px-2 max-w-2xl mx-auto relative">
                    {/* Linha de fundo */}
                    <div className="absolute top-4 left-0 right-0 h-0.5 bg-gray-100 -z-0"></div>
                    
                    {/* Step 1 */}
                    <div className="flex flex-col items-center flex-1 relative z-10">
                        <div className="w-9 h-9 rounded-full bg-primary-800 text-white flex items-center justify-center font-bold mb-2 shadow-lg ring-4 ring-white">1</div>
                        <span className="text-xs font-extrabold text-primary-900 uppercase tracking-widest">Identificação</span>
                        <p className="text-[10px] text-gray-400 font-medium">Dados da Nota Fiscal</p>
                    </div>
                    
                    {/* Linha de progresso ativa (exemplo estático como estamos em tela única) */}
                    <div className="h-0.5 bg-primary-200 flex-1 mb-8 relative z-0"></div>
                    
                    {/* Step 2 */}
                    <div className="flex flex-col items-center flex-1 relative z-10">
                        <div className="w-9 h-9 rounded-full bg-white text-primary-800 flex items-center justify-center font-bold mb-2 shadow-sm border-2 border-primary-200 ring-4 ring-white">2</div>
                        <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Itens & Estoque</span>
                        <p className="text-[10px] text-gray-400 font-medium">Produtos e Quantidades</p>
                    </div>
                </div>

                {!rapida && <div className="mb-6">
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
                </div>}

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
                    {/* Coluna 1: Dados da Nota (Step 1) */}
                    <div className="xl:col-span-4 space-y-6">
                        <div className="flex items-center space-x-3 mb-2">
                             <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-800 flex items-center justify-center font-bold shadow-inner">1</div>
                             <h3 className="text-lg font-bold text-gray-800">{rapida ? 'Dados da compra' : 'Dados da Nota Fiscal'}</h3>
                        </div>
                        
                        <div className="space-y-5 bg-gray-50/50 p-6 rounded-xl border border-gray-100 shadow-sm">

                            {rapida ? (
                                <>
                                    <Input label="Data da compra" type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required disabled={isSaving} />
                                    <CompraRapidaPanel consumo={consumo} onChange={setConsumo} sectors={sectors} pessoas={pessoas} dataCompra={issueDate} disabled={isSaving} />
                                    <details className="rounded-xl border border-gray-200 bg-white p-3" open={!!(invoiceNumber || supplierId)} data-testid="cr-nota-opcional">
                                        <summary className="cursor-pointer text-sm font-bold text-gray-700">Tem nota ou cupom? (opcional)</summary>
                                        <div className="mt-3 space-y-4">
                                            <Input label="Número da nota / cupom" value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} disabled={isSaving} placeholder="Em branco: o sistema cria (CR-...)" />
                                            <SupplierPicker value={supplierId} onChange={setSupplierId} disabled={isSaving} allowCreate optional
                                                createForCnpj={cnpjParaCadastrar} onCreateHandled={() => setCnpjParaCadastrar('')} />
                                            <p className="text-xs text-gray-500">Sem fornecedor, a compra fica em "Compra rápida (sem fornecedor)".</p>
                                        </div>
                                    </details>
                                </>
                            ) : (<>
                            <Input label="Número da Nota Fiscal / Cupom" value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} required disabled={isSaving} placeholder="Ex: 123456" />
                            <Input label="Data de Emissão" type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required disabled={isSaving} />
                            <SupplierPicker value={supplierId} onChange={setSupplierId} required disabled={isSaving} allowCreate
                                createForCnpj={cnpjParaCadastrar} onCreateHandled={() => setCnpjParaCadastrar('')} />
                            {/* Compra recorrente: repetir os itens da última nota deste fornecedor */}
                            {supplierId && !items.length && (() => {
                                const ultima = ultimaNotaDoFornecedor(productEntries || [], supplierId, entry?.id);
                                if (!ultima || !ultima.items?.length) return null;
                                return (
                                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                                        <p>Última nota deste fornecedor: <b>NF {ultima.invoiceNumber}</b> de {new Date(ultima.issueDate).toLocaleDateString('pt-BR')}, com {ultima.items.length} item(ns).</p>
                                        <button type="button" disabled={isSaving}
                                            className="mt-2 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
                                            onClick={() => {
                                                const { itens, ignorados } = itensParaRepetir(ultima, products);
                                                if (!itens.length) { toast.error('Os produtos daquela nota não estão mais ativos no catálogo.'); return; }
                                                setItems(itens as any);
                                                toast.success(`${itens.length} item(ns) copiados da NF ${ultima.invoiceNumber}. Confira quantidade e preço${ignorados ? ` (${ignorados} produto(s) inativo(s) ficaram de fora)` : ''}.`, { duration: 6000 });
                                            }}>
                                            Repetir os itens desta nota
                                        </button>
                                    </div>
                                );
                            })()}
                            </>)}
                            <div>
                                <Input label="Total impresso no documento (conferência)" type="number" step="0.01" min="0" value={documentTotal}
                                    onChange={e => setDocumentTotal(e.target.value === '' ? '' : Number(e.target.value))} disabled={isSaving} placeholder="Opcional — ex.: 128,40" />
                                {items.length > 0 && conferencia && (conferencia.confere
                                    ? <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700">✔ Confere com os itens lançados</p>
                                    : <p className="mt-1 text-xs font-bold text-amber-700">Diferença de {Math.abs(conferencia.diferenca).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} {conferencia.acimaDoDocumento ? '(itens acima do documento)' : '(faltam itens ou valores)'}</p>)}
                            </div>
                            <Input label="Observações (Opcional)" value={notes} onChange={e => setNotes(e.target.value)} disabled={isSaving} placeholder="Informações adicionais..." />
                            {accessKey && <p className="break-all rounded-lg bg-gray-50 px-3 py-2 text-[11px] text-gray-500">Chave {documentType}: <span className="font-mono">{accessKey}</span></p>}
                            
                            <div className="pt-4 border-t border-gray-200 mt-4 text-sm space-y-3">
                                <div className="flex justify-between text-gray-600">
                                    <span className="text-xs uppercase tracking-wider font-semibold">Responsável</span>
                                    <span className="font-bold text-gray-900">{entry ? getUserName(entry.registeredByUserId) : (user?.name || 'N/A')}</span>
                                </div>
                                <div className="flex justify-between text-gray-600">
                                    <span className="text-xs uppercase tracking-wider font-semibold">Registro</span>
                                    <span className="font-semibold">{entry ? new Date(entry.createdAt).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR')}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Coluna 2 e 3: Itens e Totais (Step 2) */}
                    <div className="xl:col-span-8 flex flex-col h-full bg-white rounded-xl border border-gray-100 shadow-sm">
                        <div className="p-4 sm:p-6 flex-grow space-y-5 sm:space-y-6">
                             <div className="flex flex-wrap justify-between items-center gap-3 pb-2">
                                <div className="flex items-center space-x-3">
                                    <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-800 flex items-center justify-center font-bold shadow-inner">2</div>
                                    <h3 className="text-lg font-bold text-gray-800">Adicionar Itens</h3>
                                </div>
                                <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                                    <span className="hidden lg:flex items-center text-[10px] font-extrabold text-gray-500 uppercase tracking-tight mr-2 bg-slate-100 px-3 py-1.5 rounded-lg border border-gray-200 shadow-sm">
                                        {availableProducts.length} produtos disponíveis
                                    </span>
                                    <Button type="button" variant="secondary" className="!py-1.5 !px-3 text-xs !bg-white !text-slate-700 border border-slate-200 shadow-sm hover:!bg-slate-50 transition-all font-bold" onClick={() => setIsBulkAddModalOpen(true)}>
                                         Adição em Lote
                                    </Button>
                                    <Button type="button" variant="secondary" className="!py-1.5 !px-3 text-xs !bg-white !text-slate-700 border border-slate-200 shadow-sm hover:!bg-slate-50 transition-all font-bold" onClick={() => setShowNewProductForm(true)}>
                                         Cadastrar Novo
                                    </Button>
                                </div>
                            </div>
                            
                            {/* Formulário de Adição Rápida de Item */}
                             <div className="bg-slate-50 p-3 sm:p-5 rounded-2xl border border-gray-200 shadow-sm">
                                <div className="mb-3 flex items-center gap-2">
                                    <input
                                        ref={barcodeRef}
                                        value={barcode}
                                        onChange={e => setBarcode(e.target.value)}
                                        onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); buscarPorCodigo(barcode); }}
                                        placeholder="Leitor de código de barras: bipe aqui (ou digite o EAN e tecle Enter)"
                                        className="field font-mono text-sm"
                                        inputMode="numeric"
                                        aria-label="Código de barras"
                                        disabled={isSaving}
                                    />
                                    <Button type="button" variant="outline" icon={<IconCamera className="h-4 w-4" />} onClick={() => setCamera(true)} disabled={isSaving} aria-label="Ler código de barras com a câmera">Câmera</Button>
                                    <CameraScanner open={camera} onClose={() => setCamera(false)} alvo="barras" title="Ler código de barras do produto" onResult={buscarPorCodigo} />
                                </div>
                                <div className="grid grid-cols-2 md:flex md:flex-row md:items-end gap-3 md:gap-4">
                                    <div className="col-span-2 md:flex-grow md:w-full min-w-0">
                                        <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Buscar Produto</label>
                                        <SearchSelect
                                            ref={productSelectRef}
                                            value={currentItemId}
                                            onChange={handleProductSelect}
                                            placeholder="Selecione ou digite para buscar..."
                                            searchPlaceholder="Buscar produto por nome, descrição ou categoria..."
                                            emptyText="Nenhum produto encontrado. Use “Cadastrar Novo”."
                                            options={productOptions}
                                        />
                                    </div>
                                    {produtoAtual && isFractionable(produtoAtual) && (
                                        <div className="col-span-2 md:w-40 md:shrink-0">
                                            <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Comprado em</label>
                                            <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1 text-xs font-bold">
                                                {([['pack', produtoAtual.unit], ['fraction', produtoAtual.fractionUnit]] as const).map(([valor, rotulo]) => (
                                                    <button key={valor} type="button" onClick={() => setCurrentItemUnitType(valor as 'pack' | 'fraction')}
                                                        className={`rounded-md px-2 py-2 ${currentItemUnitType === valor ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600'}`}>
                                                        {rotulo}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <div className="md:w-32 md:shrink-0">
                                        <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Quantidade</label>
                                        <Input 
                                            ref={quantityRef}
                                            type="number" 
                                            min="1" 
                                            aria-label="Quantidade do item"
                                            value={currentItemQuantity} 
                                            onChange={e => setCurrentItemQuantity(Number(e.target.value))} 
                                            onKeyDown={handleQuantityKeyDown}
                                            className="!mb-0 bg-white border-gray-200 focus:ring-primary-500 shadow-sm h-11" 
                                        />
                                    </div>
                                    <div className="md:w-40 md:shrink-0">
                                        <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5 ml-1 whitespace-nowrap">
                                            <span className="md:hidden">Custo (R$)</span>
                                            <span className="hidden md:inline">Custo por {produtoAtual?.unit || 'unidade'} (R$)</span>
                                        </label>
                                        <Input 
                                            type="number" 
                                            min="0" 
                                            step="0.0001" 
                                            ref={priceRef}
                                            aria-label="Custo do item"
                                            value={currentItemPrice} 
                                            onChange={e => setCurrentItemPrice(Number(e.target.value))} 
                                            onKeyDown={handleKeyDown}
                                            className="!mb-0 bg-white border-gray-200 focus:ring-primary-500 shadow-sm h-11 text-right font-semibold" 
                                        />
                                        {dicaPreco && <p className="mt-1 text-[10px] font-semibold leading-tight text-sky-700" data-testid="dica-preco">{dicaPreco}</p>}
                                    </div>
                                    <Button 
                                        type="button" 
                                        onClick={handleAddItem} 
                                        disabled={!currentItemId || availableProducts.length === 0} 
                                        className={`col-span-2 w-full md:w-auto h-11 px-8 font-extrabold shadow-md transition-all active:scale-95 whitespace-nowrap flex-shrink-0 flex items-center justify-center ${
                                            !currentItemId ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : 'bg-primary-600 text-white hover:bg-primary-700 border-transparent'
                                        }`}
                                    >
                                        Adicionar Item
                                    </Button>
                                </div>
                                {currentItemId && (
                                    <div className="mt-3 md:max-w-md" data-testid="local-do-item">
                                        <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Onde guardar (armário / prateleira)</label>
                                        <StorageLocationSelect value={currentItemLocation} onChange={setCurrentItemLocation} />
                                    </div>
                                )}
                                <p className="mt-2 hidden md:block text-[11px] text-gray-500">
                                    <b>Só pelo teclado:</b> digite o nome do produto e tecle <kbd className="rounded border border-gray-300 bg-white px-1">Enter</kbd> →
                                    quantidade <kbd className="rounded border border-gray-300 bg-white px-1">Enter</kbd> →
                                    custo <kbd className="rounded border border-gray-300 bg-white px-1">Enter</kbd> adiciona e volta para o produto.
                                    &nbsp;<kbd className="rounded border border-gray-300 bg-white px-1">Alt+B</kbd> leitor de código de barras ·
                                    &nbsp;<kbd className="rounded border border-gray-300 bg-white px-1">Alt+P</kbd> buscar produto ·
                                    &nbsp;<kbd className="rounded border border-gray-300 bg-white px-1">Ctrl+Enter</kbd> na quantidade adiciona direto.
                                </p>
                                {previaItem && currentItemPrice > 0 && (
                                    <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                                        <b>{currentItemQuantity} {previaItem.unidadeDigitada}</b> × {currentItemPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })} por {produtoAtual?.unit}
                                        {' = '}<b>{previaItem.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b>
                                        {currentItemUnitType === 'fraction' && (
                                            <span className="text-emerald-700"> · entra no estoque como {previaItem.equivalente.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {produtoAtual?.unit}</span>
                                        )}
                                    </p>
                                )}
                            </div>

                            {/* Lista de Itens */}
                            <div className="border border-gray-200 rounded-xl min-h-[250px] max-h-[450px] overflow-y-auto bg-gray-50/30 custom-scrollbar">
                                <PaginatedEntryItemsTable 
                                    items={items} 
                                    onRemove={handleRemoveItem} 
                                    onEdit={(indice, dados) => setItems(items.map((it, i) => (i === indice ? { ...it, ...dados } : it)))}
                                    onDestino={rapida ? undefined : (indice, destino) => setItems(items.map((it, i) => (i === indice ? { ...it, destino } : it)))}
                                    itemsPerPage={10}
                                />
                                {items.length === 0 && (
                                    <div className="flex flex-col items-center justify-center p-16 bg-white/50">
                                        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4 text-gray-300">
                                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                                            </svg>
                                        </div>
                                        <p className="text-gray-400 font-bold text-sm uppercase tracking-widest text-center">Nenhum item adicionado à nota ainda.</p>
                                        <p className="text-gray-300 text-xs mt-1">Selecione um produto acima para começar.</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Uso e consumo: itens que entram e já saem (só controle) */}
                        {!rapida && <div className="px-5 pb-4">
                            <ConsumoDiretoPanel total={items.length} quantos={qtdConsumo(items as any)} consumo={consumo} onChange={setConsumo}
                                onMarcarTodos={(d) => setItems(marcarTodos(items as any, d) as any)} sectors={sectors} dataEntrada={issueDate} />
                        </div>}

                        {/* Resumo Financeiro */}
                        <div className="border-t border-gray-100 bg-gray-50 rounded-b-xl p-5">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                {/* Subtotal */}
                                <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col shadow-sm">
                                    <span className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Subtotal Itens</span>
                                    <span className="text-xl font-extrabold text-gray-800 tracking-tight">
                                        {subtotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                    </span>
                                    <span className="text-xs text-gray-400 mt-1">{items.length} produto(s) adicionado(s)</span>
                                </div>
                                {/* Desconto */}
                                <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col shadow-sm group hover:border-amber-300 transition-colors">
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-600 mb-2 ml-1">Desconto / Ajuste</span>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 text-xs font-bold">R$</div>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-transparent focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-100 rounded-lg text-right font-extrabold text-gray-800 transition-all outline-none"
                                            value={discount}
                                            onChange={e => setDiscount(parseFloat(e.target.value) || 0)}
                                            disabled={isSaving}
                                        />
                                    </div>
                                    {discount > 0 && <span className="text-[10px] text-amber-500 font-bold mt-1.5 text-right italic">-{discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} aplicado</span>}
                                </div>
                                {/* Total Final */}
                                <div className="bg-primary-900 rounded-xl p-4 flex flex-col shadow-md">
                                    <span className="text-xs font-bold uppercase tracking-wider text-primary-300 mb-1">Total Final da Nota</span>
                                    <span className="text-2xl font-extrabold text-white tracking-tight">
                                        {totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                    </span>
                                    {discount > 0 && <span className="text-xs text-primary-300 mt-1">com desconto de {discount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                {/* Barra fixa: com muitos itens, total, conferência e botão Salvar ficam sempre à vista */}
                <div className="sticky bottom-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 -mb-4 sm:-mb-6 lg:-mb-8 mt-10 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-6px_16px_-10px_rgba(0,0,0,0.25)] backdrop-blur sm:px-6 lg:px-8" data-testid="barra-fixa">
                    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
                        <span className="text-gray-500"><b className="text-gray-900">{items.length}</b> item(ns)</span>
                        <span className="text-gray-500">Total <b className="text-lg font-black text-gray-900">{totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b></span>
                        {conferencia && items.length > 0 && (conferencia.confere
                            ? <span className="text-xs font-bold text-emerald-700">✔ confere com o documento</span>
                            : <span className="text-xs font-bold text-amber-700">{conferencia.acimaDoDocumento ? 'sobram' : 'faltam'} {Math.abs(conferencia.diferenca).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} para o documento ({Number(documentTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})</span>)}
                    </div>
                    <div className="flex gap-3">
                    <Button type="button" variant="secondary" onClick={cancelar} disabled={isSaving} className="px-8 py-3 text-sm font-bold shadow-sm rounded-xl !bg-slate-100 !text-slate-600 hover:!bg-slate-200 border-0">{entry ? 'Cancelar' : 'Sair (guardar rascunho)'}</Button>
                    <Button type="submit" disabled={isSaving} className="px-10 py-3 text-base font-extrabold shadow-md rounded-xl active:scale-95 transition-transform">{isSaving ? 'Salvando...' : rapida ? 'Confirmar compra rápida' : 'Confirmar e Salvar Entrada'}</Button>
                    </div>
                </div>
            </form>
            </Card>
            <BulkAddModal
                isOpen={isBulkAddModalOpen}
                onClose={() => setIsBulkAddModalOpen(false)}
                availableProducts={availableProducts}
                onAddItems={handleBulkAddItems}
                historicoFornecedor={historicoFornecedor}
                nomeFornecedor={suppliers.find((f: Supplier) => f.id === supplierId)?.name}
            />
        </div>
    );
};
