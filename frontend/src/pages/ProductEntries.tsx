
import React, { useState, useMemo, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { ProductEntry } from '../types';
import { listEntryDrafts, getEntryDraft, deleteEntryDraft } from '../lib/api';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { parseValorBR, dentroDaFaixa } from '../lib/format';
import toast from 'react-hot-toast';
import { CouponLookupModal } from '../components/CouponLookupModal';
import { Pagination, usePagination, PageBar, usePerPage } from '../components/ui/Pagination';
import { useDebounced } from '../components/ui/Common';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/Common';
import { IconFile, IconUpload, IconCamera, IconCart, IconPlus } from '../components/ui/Icons';

import { ArrowLeftIcon } from './entries/icons';
import { ProductEntryForm } from './entries/EntryForm';
import { DeleteEntryConfirmationModal } from './entries/DeleteEntryModal';
import { InconsistencyReportModal } from './entries/XmlImportReview';
import { useXmlImport } from './entries/useXmlImport';
import { DraftsCard } from './entries/DraftsCard';
import { EntryFilters } from './entries/EntryFilters';
import { EntryList, getSupplierName } from './entries/EntryList';

type ViewMode = 'list' | 'form';

const ProductEntries: React.FC = () => {
    const { productEntries, products, categories, orders, addProductEntry, updateProductEntry, deleteProductEntry } = useData();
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

    const { isImporting, importData, showImportModal, showCupom, setShowCupom, fileInputRef, lote,
        handleImportXML, handleFinalizeImport, fecharRevisao, abrirCupom } = useXmlImport();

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
            {drafts.length > 0 && <DraftsCard drafts={drafts} onContinuar={continuarRascunho} onExcluir={excluirRascunho} />}
            <Card className="overflow-hidden">
                <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center justify-end gap-2 border-b border-gray-200">
                    <input type="file" ref={fileInputRef} onChange={handleImportXML} multiple accept=".xml" className="hidden" />
                    {/* Estilo C: ações secundárias em contorno e UMA ação principal em destaque (a explicação de cada uma fica no "title") */}
                    <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isImporting} loading={isImporting}
                        title="Importação digital: lê o arquivo XML da nota (um ou vários de uma vez)" icon={isImporting ? undefined : <IconUpload className="h-4 w-4" />}>
                        {isImporting ? 'Processando...' : lote && lote.total > 1 ? `Importando ${lote.atual} de ${lote.total}` : 'Importar XML'}
                    </Button>
                    <Button variant="outline" onClick={() => setShowCupom(true)} disabled={isImporting} data-testid="abrir-cupom" icon={<IconCamera className="h-4 w-4" />}
                        title="Cupom fiscal (NFC-e): traz os itens lendo o QR Code">
                        Cupom fiscal (QR Code)
                    </Button>
                    <Button variant="outline" onClick={() => openAddForm(true)} data-testid="btn-compra-rapida" icon={<IconCart className="h-4 w-4" />}
                        title="Compra rápida: a mercadoria já dá baixa direto no setor que pediu">
                        Compra rápida
                    </Button>
                    <Button onClick={() => openAddForm(false)} icon={<IconPlus className="h-4 w-4" />} title="Registrar uma nova entrada digitando os dados da nota">
                        Entrada manual
                    </Button>
                </div>

                <EntryFilters {...{ searchTerm, setSearchTerm, filterSupplierId, setFilterSupplierId, startDate, setStartDate, endDate, setEndDate, valorMin, setValorMin, valorMax, setValorMax, somenteConsumo, setSomenteConsumo, hasActiveFilters, clearFilters }} />
            </Card>
            
            <div className="px-1"><PageBar page={pg.page} totalPages={pg.totalPages} perPage={pg.perPage} total={pg.total} onPageChange={goToPage} label="notas" /></div>

            <EntryList pageItems={pg.pageItems} orders={orders} expandedEntryId={expandedEntryId}
                onToggle={toggleExpandEntry} onEdit={openEditForm} onDelete={setDeletingEntry} />

            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={goToPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setEntriesPerPage} />

            <DeleteEntryConfirmationModal
                entry={deletingEntry}
                onClose={() => setDeletingEntry(null)}
                onConfirm={handleConfirmDelete}
            />

            <CouponLookupModal
                isOpen={showCupom}
                onClose={() => setShowCupom(false)}
                onFound={abrirCupom}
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
