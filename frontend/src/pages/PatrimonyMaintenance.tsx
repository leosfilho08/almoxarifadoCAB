import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PageHeader, EmptyState, StatCard, Segmented, useDebounced } from '../components/ui/Common';
import { IconSettings, IconSearch, IconPlus, IconDownload, IconPrint } from '../components/ui/Icons';
import { CategoryBadge } from '../components/PatrimonyCategory';
import { MaintenanceEditModal, MANUT_COR, emAberto } from '../components/MaintenanceEditModal';
import { useData } from '../context/DataContext';
import { listMaintenance, openMaintenance, Maintenance } from '../lib/api';
import { brl, dateBR, normalize, todayISO } from '../lib/format';
import { downloadCSV, csvNum, printReport } from '../lib/print';

/** Manutenção de patrimônio: chamados abertos, atrasados, custos e histórico por bem. */
const PatrimonyMaintenance: React.FC = () => {
    const { patrimonies, refresh } = useData();
    const [lista, setLista] = useState<Maintenance[] | null>(null);
    const [erro, setErro] = useState('');
    const [aba, setAba] = useState<'abertos' | 'concluidos' | 'todos'>('abertos');
    const [busca, setBusca] = useState('');
    const [gerenciar, setGerenciar] = useState<Maintenance | null>(null);
    const [novo, setNovo] = useState(false);
    const [bemId, setBemId] = useState('');
    const [problema, setProblema] = useState('');
    const [tipo, setTipo] = useState('Corretiva');
    const [salvando, setSalvando] = useState(false);
    const q = useDebounced(normalize(busca), 150);

    const carregar = useCallback(async () => { try { setLista(await listMaintenance()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const atrasado = (m: Maintenance) => emAberto(m) && !!m.expectedDate && new Date(m.expectedDate) < hoje;

    const kpis = useMemo(() => {
        const l = lista || [];
        const ano = new Date().getFullYear();
        return {
            abertos: l.filter(emAberto).length,
            atrasados: l.filter(atrasado).length,
            custoAno: l.filter((m) => m.status === 'Concluído' && m.closedAt && new Date(m.closedAt).getFullYear() === ano).reduce((s, m) => s + (m.cost || 0), 0),
            custoTotal: l.filter((m) => m.status === 'Concluído').reduce((s, m) => s + (m.cost || 0), 0),
        };
    }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps

    const filtrada = useMemo(() => (lista || []).filter((m) =>
        (aba === 'todos' || (aba === 'abertos' ? emAberto(m) : !emAberto(m))) &&
        (!q || normalize(`${m.tagNumber} ${m.bemName} ${m.problem} ${m.provider}`).includes(q))), [lista, aba, q]);

    const exportar = (tipoSaida: 'csv' | 'pdf') => {
        const cab = ['Tombamento', 'Bem', 'Tipo', 'Situação', 'Problema', 'Prestador', 'Aberto em', 'Previsão', 'Concluído em', 'Custo (R$)'];
        const linhas = filtrada.map((m) => [m.tagNumber, m.bemName, m.kind, m.status, m.problem, m.provider || '', dateBR(m.createdAt), m.expectedDate ? dateBR(m.expectedDate, { timeZone: 'UTC' }) : '', m.closedAt ? dateBR(m.closedAt) : '', csvNum(m.cost || 0)]);
        const total = filtrada.reduce((s, m) => s + (m.cost || 0), 0);
        if (tipoSaida === 'csv') downloadCSV('manutencao_patrimonio', cab, linhas, ['', '', '', '', '', '', '', '', 'TOTAL', csvNum(total)]);
        else printReport('Manutenção de patrimônio', `${filtrada.length} chamado(s) · custo ${brl(total)}`, cab, linhas, { footer: ['', '', '', '', '', '', '', '', 'TOTAL', csvNum(total)], align: ['l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'r'] });
    };

    const abrir = async () => {
        if (!bemId) { toast.error('Escolha o bem.'); return; }
        if (!problema.trim()) { toast.error('Descreva o problema.'); return; }
        setSalvando(true);
        try {
            await openMaintenance({ patrimonyId: bemId, problem: problema.trim(), kind: tipo });
            toast.success('Chamado aberto.'); setNovo(false); setBemId(''); setProblema(''); await carregar(); refresh(['patrimonies']);
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Manutenção de patrimônio" subtitle="Chamados por bem, com prestador, prazo e custo. O bem fica em “Manutenção” enquanto houver chamado aberto." icon={<IconSettings />}
                actions={<><Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={() => exportar('csv')}>CSV</Button><Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => exportar('pdf')}>PDF</Button><Button icon={<IconPlus className="h-4 w-4" />} onClick={() => setNovo(true)}>Novo chamado</Button></>} />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard title="Abertos" value={kpis.abertos} description="em andamento ou aguardando" tone="amber" icon={<IconSettings />} />
                <StatCard title="Atrasados" value={kpis.atrasados} description="passaram da previsão" tone="rose" icon={<IconSettings />} />
                <StatCard title="Custo no ano" value={brl(kpis.custoAno)} description="chamados concluídos" tone="indigo" icon={<IconSettings />} />
                <StatCard title="Custo total" value={brl(kpis.custoTotal)} description="desde o início" tone="emerald" icon={<IconSettings />} />
            </div>

            <Card className="space-y-3 p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Input containerClassName="flex-1" placeholder="Buscar por etiqueta, bem, problema ou prestador..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                    <Segmented value={aba} onChange={setAba} options={[{ value: 'abertos', label: 'Abertos' }, { value: 'concluidos', label: 'Encerrados' }, { value: 'todos', label: 'Todos' }]} />
                </div>
            </Card>

            {lista === null ? <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>
                : filtrada.length === 0 ? <Card><EmptyState title="Nenhum chamado aqui" description={aba === 'abertos' ? 'Nenhum bem em manutenção no momento.' : 'Ajuste a busca ou o filtro.'} /></Card>
                : (
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="lista-chamados">
                        {filtrada.map((m) => {
                            const bem = m.patrimonyId && typeof m.patrimonyId === 'object' ? m.patrimonyId : null;
                            return (
                                <Card key={m.id} className="space-y-2 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0"><p className="font-mono text-sm font-black text-gray-900">#{m.tagNumber} <span className="font-sans font-semibold">{m.bemName}</span></p>{bem && <CategoryBadge bem={bem} />}</div>
                                        <div className="flex flex-col items-end gap-1"><Badge variant={MANUT_COR[m.status] as any}>{m.status}</Badge>{atrasado(m) && <Badge variant="danger">Atrasado</Badge>}</div>
                                    </div>
                                    <p className="text-sm text-gray-800 break-words">{m.problem}</p>
                                    <p className="text-xs text-gray-500">{m.kind} · aberto em {dateBR(m.createdAt)} por {m.openedByName || '—'}{m.provider ? ` · ${m.provider}` : ''}{m.expectedDate ? ` · previsão ${dateBR(m.expectedDate, { timeZone: 'UTC' })}` : ''}{m.cost > 0 ? ` · ${brl(m.cost)}` : ''}</p>
                                    <Button size="sm" variant="outline" onClick={() => setGerenciar(m)}>{emAberto(m) ? 'Gerenciar' : 'Ver detalhes'}</Button>
                                </Card>
                            );
                        })}
                    </div>
                )}

            <MaintenanceEditModal chamado={gerenciar} onClose={() => setGerenciar(null)} onSaved={() => { carregar(); refresh(['patrimonies']); }} />

            <Modal isOpen={novo} onClose={() => setNovo(false)} size="md" title="Novo chamado de manutenção"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNovo(false)} disabled={salvando}>Cancelar</Button><Button onClick={abrir} loading={salvando}>Abrir chamado</Button></div>}>
                <div className="space-y-4">
                    <div><label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Bem *</label>
                        <SearchSelect value={bemId} onChange={setBemId} placeholder="Busque por etiqueta ou nome" searchPlaceholder="Etiqueta ou nome..."
                            options={patrimonies.filter((p) => p.status !== 'Baixado').map((p) => ({ value: p.id, label: `#${p.tagNumber} · ${p.name}`, keywords: `${p.tagNumber} ${p.name}` }))} /></div>
                    {(() => {
                        const fim = patrimonies.find((p) => p.id === bemId)?.warrantyUntil;
                        return fim && new Date(fim).toISOString().slice(0, 10) >= todayISO()
                            ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Este bem está <b>na garantia até {dateBR(fim, { timeZone: 'UTC' })}</b>. Acione o fornecedor antes de pagar pelo conserto.</p>
                            : null;
                    })()}
                    <Textarea label="Problema *" value={problema} onChange={(e) => setProblema(e.target.value)} rows={3} maxLength={1000} placeholder="Descreva o defeito ou o serviço" />
                    <Select label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option>Corretiva</option><option>Preventiva</option></Select>
                </div>
            </Modal>
        </div>
    );
};

export default PatrimonyMaintenance;
