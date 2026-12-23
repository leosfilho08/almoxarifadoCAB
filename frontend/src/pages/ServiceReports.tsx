import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader, EmptyState, Segmented, useDebounced } from '../components/ui/Common';
import { IconSettings, IconSearch, IconPlus, IconPrint, IconDownload } from '../components/ui/Icons';
import { cancelServiceReport, getServiceReport, listServiceReports, ServiceReport } from '../lib/api';
import { brl, dateBR, normalize, todayISO } from '../lib/format';
import { csvNum, downloadCSV } from '../lib/print';
import { printService } from '../lib/printService';
import { SERVICE_TYPES, serviceStatus, serviceType } from '../lib/serviceTypes';
import { draftFrom, newDraft, ServiceDraft, ServiceForm } from './services/ServiceForm';

const dia = (d?: string) => (d ? dateBR(d, { timeZone: 'UTC' }) : '-');
const COR = { Rascunho: 'warning', Finalizado: 'success', Cancelado: 'secondary' } as const;

/** Relatórios de serviços do colégio, no mesmo padrão para qualquer tipo. */
const ServiceReports: React.FC = () => {
    const [lista, setLista] = useState<ServiceReport[] | null>(null);
    const [erro, setErro] = useState('');
    const [editando, setEditando] = useState<ServiceDraft | null>(null);
    const [tipo, setTipo] = useState('');
    const [aba, setAba] = useState<'todos' | 'Rascunho' | 'Finalizado' | 'Cancelado'>('todos');
    const [busca, setBusca] = useState('');
    const [cancelando, setCancelando] = useState<ServiceReport | null>(null);
    const [motivo, setMotivo] = useState('');
    const q = useDebounced(normalize(busca), 150);
    const hoje = todayISO();

    const carregar = useCallback(async () => { try { setLista(await listServiceReports()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const nome = (r: ServiceReport) => (r.type === 'outro' ? r.title || 'Outro serviço' : serviceType(r.type).label);
    // a lista já vem da data mais recente para a mais antiga
    const ultimoDe = useCallback((key: string) => (lista || []).find((r) => r.type === key && r.status === 'Finalizado'), [lista]);

    const filtrada = useMemo(() => (lista || []).filter((r) =>
        (!tipo || r.type === tipo) && (aba === 'todos' || r.status === aba) &&
        (!q || normalize(`${r.number} ${r.title} ${serviceType(r.type).label} ${r.company} ${r.technician} ${r.place}`).includes(q))), [lista, tipo, aba, q]);
    const custo = filtrada.filter((r) => r.status === 'Finalizado').reduce((s, r) => s + (r.cost || 0), 0);

    const novo = async (key: string) => {
        const anterior = ultimoDe(key);
        try { setEditando(newDraft(key, anterior ? await getServiceReport(anterior.id) : undefined)); }
        catch (e: any) { toast.error(e.message); }
    };
    const abrir = async (r: ServiceReport) => { try { setEditando(draftFrom(await getServiceReport(r.id))); } catch (e: any) { toast.error(e.message); } };
    const imprimir = async (r: ServiceReport) => { try { printService(await getServiceReport(r.id)); } catch (e: any) { toast.error(e.message); } };
    const cancelar = async () => {
        if (!cancelando) return;
        try {
            await cancelServiceReport(cancelando.id, motivo.trim());
            toast.success(cancelando.status === 'Rascunho' ? 'Rascunho excluído.' : 'Relatório cancelado.');
            setCancelando(null); await carregar();
        } catch (e: any) { toast.error(e.message); }
    };
    const exportar = () => downloadCSV('relatorios_de_servicos',
        ['Número', 'Serviço', 'Data', 'Próximo', 'Empresa', 'Técnico', 'Nota fiscal', 'Situação', 'Valor (R$)'],
        filtrada.map((r) => [r.number, nome(r), dia(r.serviceDate), dia(r.nextDate), r.company || '', r.technician || '', r.invoice || '', r.status, csvNum(r.cost || 0)]),
        ['', '', '', '', '', '', '', 'TOTAL finalizado', csvNum(custo)]);

    if (editando) return <ServiceForm key={editando.id || editando.type} inicial={editando} onClose={(mudou) => { setEditando(null); if (mudou) carregar(); }} />;
    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Relatórios de serviços" subtitle="Climatização, elevadores, caixa d'água, extintores e os demais, no mesmo padrão." icon={<IconSettings />}
                actions={<Button variant="outline" icon={<IconDownload className="h-4 w-4" />} disabled={!filtrada.length} onClick={exportar}>CSV</Button>} />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SERVICE_TYPES.map((t) => {
                    const u = ultimoDe(t.key);
                    const st = u ? serviceStatus(u.nextDate, hoje) : null;
                    return (
                        <Card key={t.key} className="flex flex-col gap-2 p-4">
                            <div className="flex items-start justify-between gap-2">
                                <span className="font-bold text-gray-900">{t.label}</span>
                                {st ? <Badge variant={st.tone}>{st.label}</Badge> : <Badge>Sem registro</Badge>}
                            </div>
                            <p className="text-sm text-gray-600">{u ? `Último: ${dia(u.serviceDate)} · Próximo: ${dia(u.nextDate)}` : 'Nenhum relatório finalizado.'}</p>
                            <div className="mt-auto flex flex-wrap gap-2">
                                <Button icon={<IconPlus className="h-4 w-4" />} onClick={() => novo(t.key)}>Novo</Button>
                                <Button variant="ghost" onClick={() => setTipo(tipo === t.key ? '' : t.key)}>{tipo === t.key ? 'Ver todos' : 'Ver histórico'}</Button>
                            </div>
                        </Card>
                    );
                })}
            </div>

            <Card className="p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <Input containerClassName="flex-1" placeholder="Buscar por número, empresa, técnico ou local..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                    <Select aria-label="Tipo de serviço" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                        <option value="">Todos os serviços</option>
                        {SERVICE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </Select>
                    <Segmented value={aba} onChange={setAba} options={[{ value: 'todos', label: 'Todos' }, { value: 'Rascunho', label: 'Rascunhos' }, { value: 'Finalizado', label: 'Finalizados' }, { value: 'Cancelado', label: 'Cancelados' }]} />
                </div>
            </Card>

            {lista === null ? <Card className="p-6 text-sm text-gray-500">Carregando…</Card> : !filtrada.length ? (
                <Card><EmptyState title="Nenhum relatório aqui" description="Escolha um serviço acima e clique em Novo." /></Card>
            ) : (
                <div className="space-y-3">
                    <p className="text-sm text-gray-600">{filtrada.length} relatório(s) · valor dos finalizados: <b>{brl(custo)}</b></p>
                    {filtrada.map((r) => (
                        <Card key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-gray-900">{nome(r)}</span>
                                    <Badge variant={COR[r.status]}>{r.status}</Badge>
                                </div>
                                <p className="text-sm text-gray-600">{r.number} · {dia(r.serviceDate)} · {r.company || 'Sem prestador'}{r.cost ? ` · ${brl(r.cost)}` : ''}</p>
                                {r.cancelReason && <p className="text-sm text-gray-500">Cancelado: {r.cancelReason}</p>}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {r.status === 'Rascunho' && <Button onClick={() => abrir(r)}>Continuar</Button>}
                                <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => imprimir(r)}>Imprimir / PDF</Button>
                                {r.status !== 'Cancelado' && <Button variant="ghost" onClick={() => { setCancelando(r); setMotivo(''); }}>{r.status === 'Rascunho' ? 'Excluir' : 'Cancelar'}</Button>}
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            <Modal isOpen={!!cancelando} onClose={() => setCancelando(null)} size="sm" title={cancelando?.status === 'Rascunho' ? 'Excluir rascunho?' : 'Cancelar relatório?'}
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCancelando(null)}>Voltar</Button>
                    <Button variant="danger" disabled={cancelando?.status !== 'Rascunho' && motivo.trim().length < 3} onClick={cancelar}>{cancelando?.status === 'Rascunho' ? 'Excluir' : 'Cancelar relatório'}</Button></div>}>
                {cancelando?.status === 'Rascunho'
                    ? <p className="text-sm text-gray-600">O rascunho <b>{cancelando.number}</b> será apagado.</p>
                    : <><p className="mb-3 text-sm text-gray-600"><b>{cancelando?.number}</b> continua no histórico, marcado como cancelado.</p><Input label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></>}
            </Modal>
        </div>
    );
};

export default ServiceReports;
