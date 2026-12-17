
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { ProductEntry, ProductEntryItem, Supplier, Product, Category, Order, User, Sector } from '../types';
import { parseProductEntryXML, listEntryDrafts, getEntryDraft, deleteEntryDraft } from '../lib/api';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { haQuanto } from '../lib/entryDraft';
import { SupplierPicker } from '../components/SupplierPicker';
import { parseValorBR, dentroDaFaixa } from '../lib/format';
import toast from 'react-hot-toast';
import { FiscalCouponBox } from '../components/FiscalCouponBox';
import { CouponLookupModal } from '../components/CouponLookupModal';
import { findProductByBarcode } from '../lib/api';
import { Pagination, usePagination, PageBar, usePerPage } from '../components/ui/Pagination';
import { useDebounced } from '../components/ui/Common';
import { SearchSelect } from '../components/ui/SearchSelect';
import { isFractionable, perPack } from '../lib/units';
import { SimilarProductsWarning } from '../components/SimilarProductsWarning';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { UNITS_OF_MEASURE } from '../constants';
import { PageHeader } from '../components/ui/Common';
import { IconFile } from '../components/ui/Icons';

import { TrashIcon, SearchIcon, FilterIcon, ChevronDownIcon, EditIcon, XMarkIcon, PackageIcon, ArrowLeftIcon, DocumentArrowUpIcon } from './entries/icons';
import { PaginatedEntryItemsTable } from './entries/EntryItemsTable';
import { QuickProductForm } from './entries/QuickProductForm';
import { BulkAddModal } from './entries/BulkAddModal';
import { ProductEntryForm } from './entries/EntryForm';
import { DeleteEntryConfirmationModal } from './entries/DeleteEntryModal';
import { InconsistencyReportModal } from './entries/XmlImportReview';

type ViewMode = 'list' | 'form';


const ProductEntries: React.FC = () => {
    const { productEntries, products, categories, suppliers, orders, sectors, addProductEntry, updateProductEntry, deleteProductEntry, finalizeProductEntryImport } = useData();
    // Substituindo isModalOpen por viewMode
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [editingEntry, setEditingEntry] = useState<ProductEntry | undefined>(undefined);
    const [editingDraft, setEditingDraft] = useState<any>(undefined);
    const [drafts, setDrafts] = useState<any[]>([]);
    const confirmar = useConfirm();
    const carregarRascunhos = () => listEntryDrafts().then(setDrafts).catch(() => setDrafts([]));
    // Sempre que a lista é mostrada (inclusive ao voltar do formulário), confere os rascunhos
    useEffect(() => { if (viewMode === 'list') carregarRascunhos(); }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps
    const [deletingEntry, setDeletingEntry] = useState<ProductEntry | null>(null);
    const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);

    // Estados de Filtro
    const [searchTerm, setSearchTerm] = useState('');
    const [valorMin, setValorMin] = useState('');
    const [valorMax, setValorMax] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [filterSupplierId, setFilterSupplierId] = useState('');
    const [somenteConsumo, setSomenteConsumo] = useState(false);   // só notas com itens de "uso e consumo"

    // Estados para Importação XML
    const [isImporting, setIsImporting] = useState(false);
    const [importData, setImportData] = useState<any>(null);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showCupom, setShowCupom] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Importação em lote: fila de arquivos revisados um depois do outro
    const [fila, setFila] = useState<File[]>([]);
    const [lote, setLote] = useState<{ total: number; atual: number; ok: string[]; pulados: string[]; erros: string[] } | null>(null);

    /** Abre a revisão do próximo arquivo da fila (ou encerra o lote com um resumo). */
    const processarProximo = async (restantes: File[], estado: NonNullable<typeof lote>) => {
        if (!restantes.length) {
            setLote(null); setFila([]); setImportData(null); setShowImportModal(false);
            if (estado.total > 1) {
                const partes = [`${estado.ok.length} lançada(s)`];
                if (estado.pulados.length) partes.push(`${estado.pulados.length} pulada(s)`);
                if (estado.erros.length) partes.push(`${estado.erros.length} com erro: ${estado.erros.join('; ')}`);
                (estado.erros.length ? toast.error : toast.success)(`Importação em lote concluída — ${partes.join(' · ')}.`, { duration: 9000 });
            }
            return;
        }
        const [arquivo, ...depois] = restantes;
        const proximo = { ...estado, atual: estado.total - depois.length };
        setLote(proximo); setFila(depois);
        setIsImporting(true);
        try {
            const data = await parseProductEntryXML(arquivo);
            setImportData(data);
            setShowImportModal(true);
        } catch (error: any) {
            // arquivo inválido não trava o lote: registra e segue para o próximo
            const comErro = { ...proximo, erros: [...proximo.erros, `${arquivo.name} (${error.message})`] };
            if (proximo.total === 1) toast.error('Erro ao processar XML: ' + error.message);
            await processarProximo(depois, comErro);
        } finally {
            setIsImporting(false);
        }
    };

    const handleImportXML = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const arquivos = Array.from(e.target.files || []).filter((f) => /\.xml$/i.test(f.name));
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!arquivos.length) return;
        await processarProximo(arquivos, { total: arquivos.length, atual: 0, ok: [], pulados: [], erros: [] });
    };

    const handleFinalizeImport = async (finalData: any) => {
        setIsImporting(true);
        try {
            const newEntry = await finalizeProductEntryImport(finalData);
            if (newEntry) {
                const numero = importData?.invoice?.number || '';
                if (!lote || lote.total === 1) toast.success('Nota fiscal processada e entrada de produto(s) finalizada com sucesso.');
                setShowImportModal(false);
                setImportData(null);
                if (lote) await processarProximo(fila, { ...lote, ok: [...lote.ok, numero] });
            }
        } catch (error: any) {
            toast.error('Erro ao finalizar importação: ' + error.message);
        } finally {
            setIsImporting(false);
        }
    };

    /** Fechar a revisão: no lote, pula esta nota e segue para a próxima. */
    const fecharRevisao = async () => {
        setShowImportModal(false);
        if (lote && lote.total > 1) {
            const numero = importData?.invoice?.number || '?';
            setImportData(null);
            await processarProximo(fila, { ...lote, pulados: [...lote.pulados, numero] });
        } else { setLote(null); setImportData(null); }
    };

    const handleSave = async (entryData: Omit<ProductEntry, 'id' | 'createdAt'> | ProductEntry): Promise<boolean> => {
        if ('id' in entryData) {
            await updateProductEntry(entryData);
        } else {
            // Compra rápida sem número de nota: o servidor numera (CR-...), não há o que comparar
            const isDuplicate = !!entryData.invoiceNumber?.trim() && productEntries.some(
                entry =>
                    entry.invoiceNumber.trim().toLowerCase() === entryData.invoiceNumber.trim().toLowerCase() &&
                    // FIX: Safely access the `id` property of the supplierId object.
                    entry.supplierId?.id === (entryData as any).supplierId
            );

            if (isDuplicate) {
                alert('Já existe uma nota fiscal com este número para o fornecedor selecionado.');
                return false;   // não salvou: o rascunho continua guardado
            }
            await addProductEntry(entryData);
        }
        // Retorna para a lista após salvar
        setViewMode('list');
        setEditingEntry(undefined);
        setEditingDraft(undefined);
        return true;
    };

    const handleConfirmDelete = async (entryId: string) => {
        await deleteProductEntry(entryId);
    };
    
    const [novaRapida, setNovaRapida] = useState(false);
    const openAddForm = (rapida = false) => {
        setNovaRapida(rapida === true);
        setEditingEntry(undefined);
        setEditingDraft(undefined);
        setViewMode('form');
    };

    /** Continua uma nota que ficou pela metade. Busca a versão mais nova (outra pessoa pode ter mexido). */
    const continuarRascunho = async (id: string) => {
        try {
            const d = await getEntryDraft(id);
            setEditingEntry(undefined); setEditingDraft(d); setViewMode('form');
        } catch (e: any) { toast.error(e.message); carregarRascunhos(); }
    };
    const excluirRascunho = async (d: any) => {
        const nome = d.invoiceNumber ? `NF ${d.invoiceNumber}` : 'este rascunho';
        if (!(await confirmar({ title: 'Excluir rascunho', message: `Excluir ${nome}? O que foi preenchido será perdido.`, confirmLabel: 'Excluir' }))) return;
        await deleteEntryDraft(d.id).catch((e: any) => toast.error(e.message));
        carregarRascunhos();
    };
    
    const openEditForm = (entry: ProductEntry) => {
        setEditingEntry(entry);
        setViewMode('form');
    };

    const closeForm = () => {
        setViewMode('list');
        setEditingEntry(undefined);
        setEditingDraft(undefined);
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
    const vMin = parseValorBR(valorMin); const vMax = parseValorBR(valorMax);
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
            
            const matchesConsumo = !somenteConsumo || entry.items.some(i => i.destino === 'consumo');

            const total = entry.totalValue !== undefined ? entry.totalValue : entry.items.reduce((acc, item) => acc + (item.quantity * item.price), 0);
            const matchesValor = dentroDaFaixa(total, vMin, vMax);

            return matchesSearch && matchesStartDate && matchesEndDate && matchesSupplier && matchesConsumo && matchesValor;
        });
    }, [sortedEntries, debouncedSearch, startDate, endDate, filterSupplierId, somenteConsumo, vMin, vMax]);
    
    const clearFilters = () => {
        setSearchTerm('');
        setStartDate('');
        setEndDate('');
        setFilterSupplierId('');
        setSomenteConsumo(false);
        setValorMin(''); setValorMax('');
    };

    // Paginação: 20 notas por vez (a lista fica leve mesmo com centenas de registros)
    const [entriesPerPage, setEntriesPerPage] = usePerPage('entries', 20);
    const pg = usePagination(filteredEntries, entriesPerPage, `${debouncedSearch}|${filterSupplierId}|${startDate}|${endDate}|${somenteConsumo}|${valorMin}|${valorMax}|${entriesPerPage}`);
    const goToPage = (n: number) => { pg.setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };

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
                    key={editingDraft?.id || editingEntry?.id || 'nova'}
                    entry={editingEntry} 
                    draft={editingDraft}
                    onSave={handleSave} 
                    onCancel={closeForm} 
                    rapidaInicial={novaRapida}
                />
            </div>
        );
    }

    const hasActiveFilters = !!(searchTerm || filterSupplierId || startDate || endDate || somenteConsumo || valorMin || valorMax);

    // Renderização da Lista (Tabela)
    return (
        <div className="space-y-6">
            {/* Cabeçalho no padrão das demais telas */}
            <PageHeader
                title="Entradas de materiais"
                icon={<IconFile />}
                subtitle={`${filteredEntries.length} ${filteredEntries.length === 1 ? 'registro' : 'registros'}${hasActiveFilters ? ' · com filtros ativos' : ''} — notas fiscais, cupons e importações de XML.`}
            />
            {drafts.length > 0 && (
                <Card className="border-l-4 border-l-amber-400" data-testid="rascunhos">
                    <div className="border-b border-gray-100 px-4 py-3 sm:px-5">
                        <p className="font-bold text-gray-900">Rascunhos ({drafts.length})</p>
                        <p className="text-xs text-gray-500">Notas começadas e ainda não salvas. Continue de onde parou.</p>
                    </div>
                    <ul className="divide-y divide-gray-100">
                        {drafts.map((d) => (
                            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                                <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-gray-900 break-words">
                                        {d.compraRapida ? '⚡ Compra rápida' : d.invoiceNumber ? `NF ${d.invoiceNumber}` : 'Nota sem número'} · {d.supplierId?.tradeName || d.supplierId?.name || (d.compraRapida ? 'sem fornecedor' : 'fornecedor não escolhido')}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {d.items.length} item(ns){d.documentTotal != null ? ` · documento ${Number(d.documentTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}
                                        {' · '}editado {haQuanto(d.updatedAt)}{d.updatedBy?.name ? ` por ${d.updatedBy.name}` : ''}
                                    </p>
                                </div>
                                <Button onClick={() => continuarRascunho(d.id)}>Continuar</Button>
                                <Button variant="outline" onClick={() => excluirRascunho(d)} aria-label={`Excluir rascunho ${d.invoiceNumber || ''}`}>Excluir</Button>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            <Card className="overflow-hidden">
                <div className="px-4 py-3 sm:px-5 flex flex-col lg:flex-row justify-end items-stretch lg:items-center gap-3 border-b border-gray-100">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 w-full lg:w-auto lg:flex">
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleImportXML}
                            multiple
                            accept=".xml"
                            className="hidden"
                        />
                        <Button 
                            onClick={() => fileInputRef.current?.click()} 
                            disabled={isImporting}
                            className="w-full lg:w-auto bg-orange-100 !text-orange-700 hover:bg-orange-200 border-0 rounded-xl sm:rounded-2xl px-3 py-2.5 sm:px-6 sm:py-4 transform transition-all active:scale-95 shadow-sm"
                        >
                            <div className="flex flex-col items-center">
                                <span className="hidden sm:block text-[10px] font-black opacity-70 uppercase tracking-tighter">
                                    {isImporting ? 'Processando...' : 'Importação Digital'}
                                </span>
                                <span className="text-sm font-black flex items-center gap-1.5 whitespace-nowrap">
                                    {isImporting ? (
                                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-slate-400 border-t-slate-800"></div>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                                        </svg>
                                    )}
                                    {isImporting ? 'Processando...' : lote && lote.total > 1 ? `Importando ${lote.atual} de ${lote.total}` : 'Importar XML (um ou vários)'}
                                </span>
                            </div>
                        </Button>

                        <Button
                            onClick={() => setShowCupom(true)}
                            disabled={isImporting}
                            data-testid="abrir-cupom"
                            className="w-full lg:w-auto bg-sky-100 !text-sky-700 hover:bg-sky-200 border-0 rounded-xl sm:rounded-2xl px-3 py-2.5 sm:px-6 sm:py-4 transform transition-all active:scale-95 shadow-sm"
                        >
                            <div className="flex flex-col items-center">
                                <span className="hidden sm:block text-[10px] font-black opacity-70 uppercase tracking-tighter">Cupom fiscal (NFC-e)</span>
                                <span className="text-sm font-black whitespace-nowrap">Itens pelo QR Code</span>
                            </div>
                        </Button>

                        <Button onClick={() => openAddForm(true)} data-testid="btn-compra-rapida" className="w-full lg:w-auto bg-amber-500 text-white hover:bg-amber-600 !text-white shadow-md border-0 rounded-xl sm:rounded-2xl px-3 py-2.5 sm:px-6 sm:py-4 transform transition-all active:scale-95">
                            <div className="flex flex-col items-center">
                                <span className="hidden sm:block text-[10px] font-black opacity-70 uppercase tracking-tighter">Já dá baixa no setor</span>
                                <span className="text-sm font-black whitespace-nowrap">⚡ Compra rápida</span>
                            </div>
                        </Button>

                        <Button onClick={() => openAddForm(false)} className="w-full lg:w-auto bg-primary-600 text-white hover:bg-primary-700 !text-white shadow-md border-0 rounded-xl sm:rounded-2xl px-3 py-2.5 sm:px-6 sm:py-4 transform transition-all active:scale-95">
                            <div className="flex flex-col items-center">
                                <span className="hidden sm:block text-[10px] font-black opacity-70 uppercase tracking-tighter">Registrar nova</span>
                                <span className="text-sm font-black whitespace-nowrap">+ Entrada manual</span>
                            </div>
                        </Button>
                    </div>
                </div>

                {/* Área de Filtros */}
                <div className="p-3 sm:p-4 bg-gray-50 border-b border-gray-100">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-600 whitespace-nowrap">
                            <FilterIcon />
                            Filtros
                            {hasActiveFilters && (
                                <span className="bg-primary-100 text-primary-700 text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                                    {[searchTerm, filterSupplierId, startDate, endDate, valorMin, valorMax].filter(Boolean).length} ativo(s)
                                </span>
                            )}
                        </div>
                        {hasActiveFilters && (
                            <button onClick={clearFilters} className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 font-semibold transition-colors whitespace-nowrap">
                                <XMarkIcon /> Limpar tudo
                            </button>
                        )}
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <Input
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
                        <Input label="Valor a partir de (R$)" value={valorMin} onChange={e => setValorMin(e.target.value)} placeholder="Ex.: 500" inputMode="decimal" className="bg-white" data-testid="e-vmin" />
                        <Input label="Valor até (R$)" value={valorMax} onChange={e => setValorMax(e.target.value)} placeholder="Ex.: 800,00" inputMode="decimal" className="bg-white" data-testid="e-vmax" />
                    </div>
                    <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-gray-600">
                        <input type="checkbox" className="h-4 w-4 accent-amber-500" checked={somenteConsumo} onChange={e => setSomenteConsumo(e.target.checked)} />
                        Só notas com itens de uso e consumo
                    </label>
                </div>
            </Card>
            
            <div className="px-1"><PageBar page={pg.page} totalPages={pg.totalPages} perPage={pg.perPage} total={pg.total} onPageChange={goToPage} label="notas" /></div>

            {/* Tabela (telas grandes) */}
            <div className="hidden lg:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="bg-primary-900/5 border-b border-gray-200">
                                    <th scope="col" className="w-12 px-4 py-3"></th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Nota Fiscal</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Fornecedor</th>
                                    <th scope="col" className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Data Emissão</th>
                                    <th scope="col" className="px-4 py-3 text-center text-xs font-bold text-gray-600 uppercase tracking-wider">Itens / Qtd.</th>
                                    <th scope="col" className="px-4 py-3 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Valor Total</th>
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
                                                        isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-400 hover:bg-gray-200 hover:text-gray-600'
                                                    }`}
                                                    title={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'}
                                                >
                                                    <ChevronDownIcon isOpen={isExpanded} />
                                                </button>
                                            </td>
                                            <td className="px-4 py-4">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="text-sm font-bold text-gray-900">#{entry.invoiceNumber}</span>
                                                    {entry.compraRapida && <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white" data-testid="selo-compra-rapida">⚡ Compra rápida</span>}
                                                    {!entry.compraRapida && entry.items.some(i => i.destino === 'consumo') && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800" data-testid="selo-consumo-nota">Uso e consumo</span>}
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
                                                    <span className="text-xs text-gray-400">{distinctProducts} produto{distinctProducts !== 1 ? 's' : ''}</span>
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
                                                    <button
                                                        onClick={() => openEditForm(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-700 transition-colors shadow-sm"
                                                    >
                                                        <EditIcon /> Editar
                                                    </button>
                                                    <button
                                                        onClick={() => setDeletingEntry(entry)}
                                                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors shadow-sm"
                                                    >
                                                        <TrashIcon className="h-4 w-4" /> Excluir
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <tr>
                                                <td colSpan={7} className="p-0 border-b border-primary-100">
                                                    <div className="bg-gray-50 p-5 border-l-4 border-primary-400">
                                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                                            {/* Itens da Nota */}
                                                            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                                                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
                                                                    <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                                                    <h4 className="font-bold text-gray-800 text-sm">Itens desta Nota Fiscal</h4>
                                                                    <span className="ml-auto text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{entry.items.length} produto(s)</span>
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
                                                                    <span className="ml-auto text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{associatedOrders.length} pedido(s)</span>
                                                                </div>
                                                                <div className="p-3">
                                                                    {associatedOrders.length > 0 ? (
                                                                        <ul className="space-y-2 max-h-56 overflow-y-auto">
                                                                            {associatedOrders.map(order => (
                                                                                <li key={order.id} className="text-sm text-gray-700 px-3 py-2 bg-amber-50 rounded-lg border border-amber-100 flex items-center gap-2">
                                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"></span>
                                                                                    <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                                                    <span className="ml-auto text-xs text-gray-400">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                                                </li>
                                                                            ))}
                                                                        </ul>
                                                                    ) : (
                                                                        <p className="text-sm text-gray-400 italic py-4 text-center">Nenhum pedido associado encontrado.</p>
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
                                        <td colSpan={7} className="px-6 py-4 text-center text-sm text-gray-500">
                                            Nenhuma entrada encontrada para os filtros selecionados.
                                        </td>
                                    </tr>
                                )}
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
                                            <span className="font-bold text-base text-gray-900">{entry.compraRapida ? '' : 'NF '}#{entry.invoiceNumber}</span>
                                            {entry.compraRapida && <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500 text-white" data-testid="selo-compra-rapida">⚡ Compra rápida</span>}
                                            {!entry.compraRapida && entry.items.some(i => i.destino === 'consumo') && <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800" data-testid="selo-consumo-nota">Uso e consumo</span>}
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
                                            isExpanded ? 'bg-primary-100 text-primary-700' : 'text-gray-400 bg-gray-100 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ChevronDownIcon isOpen={isExpanded} />
                                    </button>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                    <span>📅 {new Date(entry.issueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span>📦 {totalQty} unid. / {entry.items.length} produto(s)</span>
                                </div>
                                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2">
                                    <button
                                        onClick={() => openEditForm(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-700 transition-colors"
                                    >
                                        <EditIcon /> Editar
                                    </button>
                                    <button
                                        onClick={() => setDeletingEntry(entry)}
                                        className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                                    >
                                        <TrashIcon className="h-4 w-4" /> Excluir
                                    </button>
                                </div>
                            </div>
                            {isExpanded && (
                                <div className="bg-gray-50 border-t border-gray-100 p-4 border-l-4 border-l-primary-400 flex flex-col gap-3">
                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Itens da Nota</h4>
                                            <span className="ml-auto text-xs text-gray-400">{entry.items.length} produto(s)</span>
                                        </div>
                                        <div className="p-2">
                                            <PaginatedEntryItemsTable items={entry.items} readOnly={true} itemsPerPage={5} />
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="px-3 py-2 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                                            <h4 className="font-bold text-gray-800 text-xs">Pedidos Associados</h4>
                                            <span className="ml-auto text-xs text-gray-400">{associatedOrders.length}</span>
                                        </div>
                                        <div className="p-2">
                                            {associatedOrders.length > 0 ? (
                                                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                                                    {associatedOrders.map(order => (
                                                        <li key={order.id} className="text-xs text-gray-700 px-2 py-1.5 bg-amber-50 rounded-lg border border-amber-100 flex justify-between">
                                                            <span>Pedido <strong>#{order.id.slice(-6)}</strong> — {getSectorName(order.sectorId)}</span>
                                                            <span className="text-gray-400">{new Date(order.createdAt).toLocaleDateString('pt-BR')}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="text-xs text-gray-400 italic py-3 text-center">Nenhum pedido associado.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>
                    );
                }) : (
                    <Card className="p-6 text-center text-gray-400 md:col-span-2">
                        <p className="font-medium">Nenhuma entrada encontrada para os filtros selecionados.</p>
                    </Card>
                )}
            </div>

            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={goToPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setEntriesPerPage} />

            <DeleteEntryConfirmationModal
                entry={deletingEntry}
                onClose={() => setDeletingEntry(null)}
                onConfirm={handleConfirmDelete}
            />

            <CouponLookupModal
                isOpen={showCupom}
                onClose={() => setShowCupom(false)}
                onFound={(data) => { setShowCupom(false); setLote(null); setFila([]); setImportData(data); setShowImportModal(true); }}
            />

            <InconsistencyReportModal
                isOpen={showImportModal}
                onClose={fecharRevisao}
                progresso={lote && lote.total > 1 ? `${lote.atual} de ${lote.total}` : undefined}
                importData={importData}
                categories={categories}
                allProducts={products}
                onFinalize={handleFinalizeImport}
            />
        </div>
    );
};


export default ProductEntries;
