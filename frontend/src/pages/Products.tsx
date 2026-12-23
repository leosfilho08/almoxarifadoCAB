
import React, { useState, useMemo, useEffect } from 'react';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { PageHeader, EmptyState, Segmented, StatCard, useDebounced } from '../components/ui/Common';
import { IconBox, IconPlus, IconSearch, IconEdit, IconTrash, IconClock, IconAlert, IconDownload, IconArrowUp, IconArrowDown, IconCamera } from '../components/ui/Icons';
import { CameraScanner } from '../components/CameraScanner';
import { cn } from '../components/ui/cn';
import { brl, normalize, shortId, round2 } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { uploadProductPhoto } from '../lib/api';
import { UnitsCleanupModal } from '../components/UnitsCleanupModal';
import { DuplicatesModal } from '../components/DuplicatesModal';
import { AliasReviewModal } from '../components/AliasReviewModal';
import { produtoTexto } from '../lib/search';
import { downloadCSV, csvNum } from '../lib/print';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Product } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { ProductHistoryModal } from '../components/ProductHistoryModal';
import { isFractionable, stockEquivalent, perPack } from '../lib/units';
import toast from 'react-hot-toast';
import { useStorageName } from '../components/StorageLocationSelect';
import { ProductForm } from './products/ProductForm';
import { CategoryManagerModal } from './products/CategoryManagerModal';
import { DeleteConfirmationModal } from './products/DeleteProductModal';
import { StockFilter, SortKey, LOW_KEY, stockStatus, Miniatura, ImagemCartao, StatusBadge } from './products/cards';

const Products: React.FC<{ onViewKardex?: (productId: string) => void }> = ({ onViewKardex }) => {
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
