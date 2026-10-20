
import React, { useState, useMemo, useRef } from 'react';
import { Badge } from '../components/ui/Badge';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { PageHeader, EmptyState, StatCard, Segmented, useDebounced } from '../components/ui/Common';
import { IconBuilding, IconPlus, IconDownload, IconUpload, IconSearch, IconEdit, IconTrash, IconRefresh, IconFile, IconArrowDown } from '../components/ui/Icons';
import { brl, dateBR, normalize, refId, refName, plural } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { SearchSelect } from '../components/ui/SearchSelect';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, Patrimony, PatrimonySector, PatrimonyStatus, PatrimonyLocation, PatrimonyResponsible } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import toast from 'react-hot-toast';

const MovementModal: React.FC<{
    patrimony: Patrimony;
    sectors: PatrimonySector[];
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: any) => Promise<void>;
}> = ({ patrimony, sectors, isOpen, onClose, onSubmit }) => {
    const [destinationSector, setDestinationSector] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [reason, setReason] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (quantity > patrimony.quantity) {
            toast.error('Quantidade superior à disponível.');
            return;
        }
        setIsSaving(true);
        try {
            await onSubmit({
                originSector: typeof patrimony.sector === 'object' && patrimony.sector !== null ? ((patrimony.sector as any).id || (patrimony.sector as any)._id) : patrimony.sector,
                destinationSector,
                quantity,
                reason
            });
            onClose();
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Movimentar: ${patrimony.name}`}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 mb-4">
                    <p className="text-xs font-bold text-slate-400 uppercase">Origem Atual</p>
                    <p className="font-bold text-slate-700">
                        {typeof patrimony.sector === 'object' && patrimony.sector !== null ? (patrimony.sector as any).name : sectors.find(s => (s.id === (patrimony.sector as any) || (s as any)._id === (patrimony.sector as any)))?.name || 'Desconhecido'}
                    </p>
                </div>
                <Select label="Setor de Destino" value={destinationSector} onChange={e => setDestinationSector(e.target.value)} required>
                    <option value="">Selecione o destino...</option>
                    {sectors.filter(s => {
                        const currentSectorId = typeof patrimony.sector === 'object' && patrimony.sector !== null ? ((patrimony.sector as any).id || (patrimony.sector as any)._id) : patrimony.sector;
                        return (s.id !== currentSectorId && (s as any)._id !== currentSectorId);
                    }).map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </Select>
                <Input label="Quantidade a Movimentar" type="number" min="1" max={patrimony.quantity} value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 1)} required />
                <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Motivo da Movimentação</label>
                    <textarea 
                        value={reason} 
                        onChange={e => setReason(e.target.value)} 
                        className="field min-h-[80px]"
                        placeholder="Justifique a movimentação..."
                        required
                    />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                    <Button type="submit" disabled={isSaving} >
                        Confirmar Solicitação
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

const DischargeModal: React.FC<{
    patrimony: Patrimony;
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (data: any) => Promise<void>;
}> = ({ patrimony, isOpen, onClose, onConfirm }) => {
    const [reason, setReason] = useState(`Declaramos para os devidos fins que o item ${patrimony.name} (TAG: ${patrimony.tagNumber}) está sendo descarregado do patrimônio por motivo de obsolescência/danos irreparáveis.`);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onConfirm({ reason });
            onClose();
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Dar Baixa no Patrimônio`}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-red-50 p-4 rounded-xl border border-red-100 mb-4">
                    <p className="text-red-700 text-sm font-medium">Atenção: Esta ação marcará o item como 'Baixado' e deve ser usada apenas para material descartado ou sem utilidade.</p>
                </div>
                <div>
                    <label className="block text-sm font-bold text-slate-700 mb-1">Termo de Descarte / Motivo (Editável)</label>
                    <textarea 
                        value={reason} 
                        onChange={e => setReason(e.target.value)} 
                        className="field min-h-[150px]"
                        required
                    />
                </div>
                
                <div className="grid grid-cols-2 gap-6 py-6 border-y border-slate-100">
                    <div className="text-center">
                        <div className="h-16 border-b border-dashed border-slate-300 mb-2"></div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Assinatura Responsável Setor</p>
                    </div>
                    <div className="text-center">
                        <div className="h-16 border-b border-dashed border-slate-300 mb-2"></div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Assinatura Patrimônio</p>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                    <Button type="submit" disabled={isSaving} variant="danger">
                        Confirmar Baixa Permanente
                    </Button>
                </div>
            </form>
        </Modal>
    );
};


const CLASSIFICATIONS = ['MÓVEIS E UTENSÍLIOS', 'COMPUTADORES E PERIFÉRICOS', 'MÁQUINAS E EQUIPAMENTOS', 'EQUIPAMENTOS DE SONORIZAÇÃO', 'VEÍCULOS', 'INSTALAÇÕES', 'OUTROS'];

const PatrimonyForm: React.FC<{
    patrimony?: Patrimony;
    sectors: PatrimonySector[];
    locations: PatrimonyLocation[];
    responsibles: PatrimonyResponsible[];
    onSave: (patrimony: any) => Promise<void>;
    onCancel: () => void;
}> = ({ patrimony, sectors, locations, responsibles, onSave, onCancel }) => {
    const [form, setForm] = useState({
        name: patrimony?.name || '',
        description: patrimony?.description || '',
        tagNumber: patrimony?.tagNumber || '',
        sector: refId(patrimony?.sector),
        location: refId(patrimony?.location),
        responsible: refId(patrimony?.responsible),
        status: patrimony?.status || PatrimonyStatus.Active,
        quantity: patrimony?.quantity || 1,
        acquisitionDate: patrimony?.acquisitionDate ? new Date(patrimony.acquisitionDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        value: patrimony?.value || 0,
        classification: patrimony?.classification || '',
        invoiceNumber: patrimony?.invoiceNumber || '',
    });
    const [saving, setSaving] = useState(false);
    const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.sector) { toast.error('Selecione um setor.'); return; }
        setSaving(true);
        try {
            const data = {
                ...form,
                quantity: Math.max(1, Number(form.quantity) || 1),
                value: Number(form.value) || 0,
                location: form.location || null,
                responsible: form.responsible || null,
                description: form.description || form.name,
            };
            await onSave(patrimony ? { ...patrimony, ...data } : data);
        } finally { setSaving(false); }
    };

    return (
        <form onSubmit={submit} className="space-y-6">
            <section>
                <h4 className="mb-3 border-b border-gray-100 pb-2 text-[11px] font-black uppercase tracking-widest text-gray-500">Identificação do bem</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Input label="Etiqueta (tombamento)" value={form.tagNumber} onChange={set('tagNumber')} required disabled={saving} placeholder="Ex.: 867" />
                    <Input label="Nome do bem" containerClassName="md:col-span-2" value={form.name} onChange={set('name')} required disabled={saving} placeholder="Ex.: Projetor Epson PowerLite" />
                    <Input label="Descrição completa" containerClassName="md:col-span-3" value={form.description} onChange={set('description')} disabled={saving} placeholder="Modelo, cor, especificações..." />
                    <div>
                        <label className="field-label">Classificação contábil</label>
                        <input className="field" list="patr-class" value={form.classification} onChange={set('classification')} disabled={saving} />
                        <datalist id="patr-class">{CLASSIFICATIONS.map((c) => <option key={c} value={c} />)}</datalist>
                    </div>
                    <Input label="Nota fiscal" value={form.invoiceNumber} onChange={set('invoiceNumber')} disabled={saving} />
                    <Select label="Status" value={form.status} onChange={set('status')} disabled={saving}>
                        {Object.values(PatrimonyStatus).map((s) => <option key={s} value={s}>{s}</option>)}
                    </Select>
                </div>
            </section>
            <section>
                <h4 className="mb-3 border-b border-gray-100 pb-2 text-[11px] font-black uppercase tracking-widest text-gray-500">Localização e aquisição</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <SearchSelect label="Setor" required disabled={saving} value={form.sector}
                        onChange={(v) => setForm({ ...form, sector: v })}
                        options={sectors.map((s) => ({ value: s.id, label: s.name }))}
                        placeholder="Selecione o setor..." searchPlaceholder="Buscar setor..." emptyText="Nenhum setor encontrado." />
                    <SearchSelect label="Local" disabled={saving} value={form.location}
                        onChange={(v) => setForm({ ...form, location: v })}
                        options={locations.map((l) => ({ value: l.id, label: l.name }))}
                        clearLabel="Não informado" placeholder="Não informado" searchPlaceholder="Buscar local..." emptyText="Nenhum local encontrado." />
                    <SearchSelect label="Responsável" disabled={saving} value={form.responsible}
                        onChange={(v) => setForm({ ...form, responsible: v })}
                        options={responsibles.map((r) => ({ value: r.id, label: r.name, description: r.email || r.phone || undefined }))}
                        clearLabel="Não informado" placeholder="Não informado" searchPlaceholder="Buscar responsável..." emptyText="Nenhum responsável encontrado." />
                    <Input label="Data de aquisição" type="date" value={form.acquisitionDate} onChange={set('acquisitionDate')} required disabled={saving} />
                    <Input label="Valor unitário (R$)" type="number" step="0.01" min="0" value={form.value} onChange={set('value')} disabled={saving} />
                    <Input label="Quantidade" type="number" min="1" value={form.quantity} onChange={set('quantity')} disabled={saving} />
                </div>
            </section>
            <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <Button variant="secondary" onClick={onCancel} disabled={saving}>Cancelar</Button>
                <Button type="submit" loading={saving}>Salvar patrimônio</Button>
            </div>
        </form>
    );
};

const statusVariant = (s: PatrimonyStatus) => (s === PatrimonyStatus.Active ? 'success' : s === PatrimonyStatus.Maintenance ? 'warning' : s === PatrimonyStatus.Discharged ? 'danger' : 'secondary');

const Patrimonies: React.FC = () => {
    const { user } = useAuth();
    const {
        patrimonies, patrimonySectors, patrimonyLocations, patrimonyResponsibles, addPatrimony, updatePatrimony, deletePatrimony,
        addPatrimonyMovement, importPatrimoniesCSV,
    } = useData();
    const isAdmin = hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any);
    const [search, setSearch] = useState('');
    const [sector, setSector] = useState('all');
    const [location, setLocation] = useState('all');
    const [status, setStatus] = useState('all');
    const [classification, setClassification] = useState('all');
    const [view, setView] = useState<'table' | 'cards'>('table');
    const [modal, setModal] = useState(false);
    const [editing, setEditing] = useState<Patrimony | undefined>();
    const [target, setTarget] = useState<Patrimony | null>(null);
    const [moveOpen, setMoveOpen] = useState(false);
    const [dischargeOpen, setDischargeOpen] = useState(false);
    const [deleting, setDeleting] = useState<Patrimony | null>(null);
    const [importing, setImporting] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const q = useDebounced(normalize(search), 200);

    const classifications = useMemo(() => Array.from(new Set(patrimonies.map((p) => p.classification).filter(Boolean) as string[])).sort(), [patrimonies]);

    // Texto de busca pré-calculado (a busca fica instantânea mesmo com milhares de bens)
    const indexed = useMemo(() => patrimonies.map((p) => ({ p, text: normalize(`${p.tagNumber} ${p.name} ${p.description} ${refName(p.location, '')} ${refName(p.sector, '')} ${p.invoiceNumber || ''}`) })), [patrimonies]);

    const filtered = useMemo(() => indexed.filter(({ p, text }) =>
        (sector === 'all' || refId(p.sector) === sector) &&
        (location === 'all' || refId(p.location) === location) &&
        (status === 'all' || p.status === status) &&
        (classification === 'all' || p.classification === classification) &&
        (!q || text.includes(q))).map((x) => x.p), [indexed, sector, location, status, classification, q]);

    const totals = useMemo(() => ({
        items: filtered.reduce((s, p) => s + (p.quantity || 1), 0),
        value: filtered.reduce((s, p) => s + (Number(p.value) || 0) * (p.quantity || 1), 0),
    }), [filtered]);

    const pg = usePagination(filtered, view === 'table' ? 25 : 12, `${sector}|${location}|${status}|${classification}|${q}|${view}`);

    const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImporting(true);
        const id = toast.loading('Importando CSV...');
        try {
            const res = await importPatrimoniesCSV(file);
            toast.success(res.message || 'Importação concluída!', { id });
            if (res.details?.errors?.length) toast.error(`${res.details.errors.length} linha(s) com erro. Ex.: ${res.details.errors[0]}`, { duration: 8000 });
        } catch (err: any) { toast.error(err.message, { id }); }
        finally { setImporting(false); if (fileRef.current) fileRef.current.value = ''; }
    };

    const downloadTemplate = () => {
        const headers = ['Ação', 'Tombamento', 'Nome', 'Descrição', 'Quantidade', 'Setor', 'Local', 'Responsável', 'Status', 'Data Aquisição', 'Valor Unitário', 'Classificação', 'Nota Fiscal'];
        const row = ['INCLUIR', '1234', 'Projetor Epson', 'Projetor multimídia PowerLite', '1', 'Sala 12', 'Sala 12', 'João Silva', 'Ativo', '26/07/2024', '2699,10', 'COMPUTADORES E PERIFÉRICOS', '187870'];
        const blob = new Blob(['\ufeff' + [headers.join(';'), row.join(';')].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'modelo_importacao_patrimonio.csv' });
        document.body.appendChild(a); a.click(); a.remove();
    };

    const save = async (data: any) => {
        if (editing) { await updatePatrimony(data); toast.success('Patrimônio atualizado!'); }
        else { await addPatrimony(data); toast.success('Patrimônio cadastrado!'); }
        setModal(false); setEditing(undefined);
    };

    const clearFilters = () => { setSearch(''); setSector('all'); setLocation('all'); setStatus('all'); setClassification('all'); };
    const hasFilters = search || sector !== 'all' || location !== 'all' || status !== 'all' || classification !== 'all';

    // Ações em ícones neutros (o vermelho fica só na confirmação), com nome acessível e área de toque de 40px
    const iconBtn = 'inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-lg text-gray-500 transition-colors';
    const actions = (p: Patrimony) => (
        <div className="flex items-center justify-end gap-0.5">
            <button className={`${iconBtn} hover:bg-gray-100 hover:text-gray-800`} title="Movimentar (transferir de setor)" aria-label={`Movimentar ${p.name}`} onClick={() => { setTarget(p); setMoveOpen(true); }}><IconRefresh className="h-4 w-4" /></button>
            {isAdmin && <button className={`${iconBtn} hover:bg-gray-100 hover:text-primary-700`} title="Editar" aria-label={`Editar ${p.name}`} onClick={() => { setEditing(p); setModal(true); }}><IconEdit className="h-4 w-4" /></button>}
            {isAdmin && p.status !== PatrimonyStatus.Discharged && <button className={`${iconBtn} hover:bg-amber-50 hover:text-amber-700`} title="Dar baixa (descarte, doação, perda)" aria-label={`Dar baixa em ${p.name}`} onClick={() => { setTarget(p); setDischargeOpen(true); }}><IconArrowDown className="h-4 w-4" /></button>}
            {isAdmin && <button className={`${iconBtn} hover:bg-red-50 hover:text-red-600`} title="Excluir" aria-label={`Excluir ${p.name}`} onClick={() => setDeleting(p)}><IconTrash className="h-4 w-4" /></button>}
        </div>
    );
    // "Sala 03 / Sala 03": o local só aparece quando é diferente do setor
    const localDiferente = (p: Patrimony) => {
        const loc = refName(p.location, '');
        return loc && loc.trim().toLowerCase() !== refName(p.sector, '').trim().toLowerCase() ? loc : '';
    };

    return (
        <div className="space-y-5">
            <PageHeader title="Bens patrimoniais" subtitle="Inventário de bens por setor e local, com etiqueta, nota fiscal e classificação contábil." icon={<IconBuilding />}
                actions={isAdmin && <>
                    <input type="file" ref={fileRef} className="hidden" accept=".csv" onChange={onImport} />
                    <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={downloadTemplate}>Modelo CSV</Button>
                    <Button variant="outline" icon={<IconUpload className="h-4 w-4" />} loading={importing} onClick={() => fileRef.current?.click()}>Importar CSV</Button>
                    <Button icon={<IconPlus className="h-4 w-4" />} onClick={() => { setEditing(undefined); setModal(true); }}>Novo bem</Button>
                </>} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard title="Bens (filtro atual)" value={totals.items.toLocaleString('pt-BR')} description={plural(filtered.length, 'registro', 'registros')} icon={<IconBuilding />} tone="indigo" />
                <StatCard title="Valor do inventário" value={brl(totals.value)} description="Soma dos valores de aquisição" icon={<IconFile />} tone="emerald" />
                <StatCard title="Setores / locais" value={`${patrimonySectors.length} / ${patrimonyLocations.length}`} description="Cadastrados" icon={<IconBuilding />} tone="amber" />
            </div>

            <Card className="p-4 space-y-3">
                <div className="flex flex-col lg:flex-row gap-3">
                    <Input containerClassName="flex-1" placeholder="Buscar por etiqueta, nome, descrição, local ou NF..." aria-label="Buscar bem" value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} />
                    <Segmented value={view} onChange={setView} options={[{ value: 'table', label: 'Tabela' }, { value: 'cards', label: 'Cartões' }]} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <SearchSelect value={sector === 'all' ? '' : sector} onChange={(v) => setSector(v || 'all')}
                        options={patrimonySectors.map((s) => ({ value: s.id, label: s.name }))}
                        clearLabel="Todos os setores" placeholder="Todos os setores" searchPlaceholder="Buscar setor..." />
                    <SearchSelect value={location === 'all' ? '' : location} onChange={(v) => setLocation(v || 'all')}
                        options={patrimonyLocations.map((l) => ({ value: l.id, label: l.name }))}
                        clearLabel="Todos os locais" placeholder="Todos os locais" searchPlaceholder="Buscar local..." />
                    <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrar por status"><option value="all">Todos os status</option>{Object.values(PatrimonyStatus).map((s) => <option key={s} value={s}>{s}</option>)}</Select>
                    <Select value={classification} onChange={(e) => setClassification(e.target.value)} aria-label="Filtrar por classificação contábil"><option value="all">Todas as classificações</option>{classifications.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
                </div>
                {hasFilters && <button onClick={clearFilters} className="text-xs font-semibold text-primary-700 hover:underline">Limpar filtros</button>}
            </Card>

            {filtered.length === 0 ? (
                <Card><EmptyState title="Nenhum bem encontrado" description={patrimonies.length ? 'Ajuste os filtros.' : 'Cadastre um bem, importe um CSV ou importe a planilha patrimonial em Backup e configurações.'} /></Card>
            ) : view === 'table' ? (
                <Card>
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead><tr><th>Etiqueta</th><th>Bem</th><th>Setor / Local</th><th>Classificação</th><th>Status</th><th className="!text-right">Valor</th><th className="!text-right">Ações</th></tr></thead>
                            <tbody>
                                {pg.pageItems.map((p) => (
                                    <tr key={p.id}>
                                        <td className="font-mono font-bold text-gray-900 whitespace-nowrap">{p.tagNumber}</td>
                                        <td className="max-w-[320px]"><p className="font-medium text-gray-900 truncate" title={p.description}>{p.name}</p><p className="text-xs text-gray-600">NF {p.invoiceNumber || '-'} · {dateBR(p.acquisitionDate, { timeZone: 'UTC' })}{p.quantity > 1 ? ` · ${p.quantity} un.` : ''}</p></td>
                                        <td><p className="text-gray-800">{refName(p.sector)}</p>{localDiferente(p) && <p className="text-xs text-gray-600">{localDiferente(p)}</p>}</td>
                                        <td className="text-xs">{p.classification || '-'}</td>
                                        <td><Badge variant={statusVariant(p.status) as any}>{p.status}</Badge></td>
                                        <td className="text-right whitespace-nowrap">{brl((Number(p.value) || 0) * (p.quantity || 1))}</td>
                                        <td>{actions(p)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="border-t border-gray-100 px-4"><Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} /></div>
                </Card>
            ) : (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {pg.pageItems.map((p) => (
                            <Card key={p.id} className="p-5 flex flex-col gap-3">
                                <div className="flex items-start justify-between gap-2">
                                    <Badge variant={statusVariant(p.status) as any}>{p.status}</Badge>
                                    <span className="font-mono text-xs font-bold text-gray-600">#{p.tagNumber}</span>
                                </div>
                                <div><h3 className="font-bold text-gray-900 line-clamp-2">{p.name}</h3><p className="text-xs text-gray-600">{p.classification || 'Sem classificação'}</p></div>
                                <div className="grid grid-cols-2 gap-2 border-t border-gray-100 pt-3 text-sm">
                                    <div><p className="text-[10px] font-bold uppercase text-gray-600">Setor</p><p className="truncate text-gray-800">{refName(p.sector)}</p></div>
                                    <div><p className="text-[10px] font-bold uppercase text-gray-600">Local</p><p className="truncate text-gray-800">{refName(p.location)}</p></div>
                                    <div><p className="text-[10px] font-bold uppercase text-gray-600">NF</p><p className="text-gray-800">{p.invoiceNumber || '-'}</p></div>
                                    <div><p className="text-[10px] font-bold uppercase text-gray-600">Valor</p><p className="font-bold text-gray-900">{brl((Number(p.value) || 0) * (p.quantity || 1))}</p></div>
                                </div>
                                <div className="mt-auto border-t border-gray-100 pt-2">{actions(p)}</div>
                            </Card>
                        ))}
                    </div>
                    <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                </>
            )}

            <Modal isOpen={modal} onClose={() => setModal(false)} size="lg" title={editing ? `Editar bem #${editing.tagNumber}` : 'Novo bem patrimonial'}>
                {modal && <PatrimonyForm patrimony={editing} sectors={patrimonySectors} locations={patrimonyLocations} responsibles={patrimonyResponsibles} onSave={save} onCancel={() => setModal(false)} />}
            </Modal>

            {target && (
                <MovementModal patrimony={target} sectors={patrimonySectors} isOpen={moveOpen} onClose={() => setMoveOpen(false)}
                    onSubmit={async (data) => {
                        await addPatrimonyMovement({ ...data, patrimonyId: target.id, requestedBy: user?.id });
                        toast.success('Solicitação de movimentação registrada.');
                        setMoveOpen(false);
                    }} />
            )}
            {target && (
                <DischargeModal patrimony={target} isOpen={dischargeOpen} onClose={() => setDischargeOpen(false)}
                    onConfirm={async (data) => {
                        await updatePatrimony({ ...target, sector: refId(target.sector), location: refId(target.location) || null, responsible: refId(target.responsible) || null, status: PatrimonyStatus.Discharged, notes: data.reason });
                        setDischargeOpen(false);
                        toast.success('Baixa registrada com sucesso!');
                    }} />
            )}
            <Modal isOpen={!!deleting} onClose={() => setDeleting(null)} size="sm" title="Excluir bem?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDeleting(null)}>Cancelar</Button>
                    <Button variant="danger" onClick={async () => { if (deleting) { await deletePatrimony(deleting.id); toast.success('Bem excluído.'); setDeleting(null); } }}>Excluir</Button></div>}>
                <p className="text-sm text-gray-700">O bem <b>#{deleting?.tagNumber} — {deleting?.name}</b> será removido definitivamente. Para bens descartados prefira <b>Dar baixa</b>, que mantém o histórico.</p>
            </Modal>
        </div>
    );
};

export default Patrimonies;
