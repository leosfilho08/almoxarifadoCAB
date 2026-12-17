import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Textarea } from './ui/Input';
import { Select } from './ui/Select';
import { Segmented } from './ui/Common';
import { CategoryBadge } from './PatrimonyCategory';
import { AssetTimeline } from './AssetTimeline';
import { AssetPhotoEditor } from './AssetPhotoEditor';
import { MaintenanceEditModal, MANUT_COR, emAberto } from './MaintenanceEditModal';
import { getAssetHistory, AssetEvent, Maintenance, listMaintenanceOfAsset, listMyMaintenance, openMaintenance } from '../lib/api';
import { dateBR, refName } from '../lib/format';

const statusVariant = (s: string) => (s === 'Ativo' ? 'success' : s === 'Manutenção' ? 'warning' : s === 'Baixado' ? 'danger' : 'secondary');

/**
 * Ficha interna do bem: foto, onde está, linha do tempo e manutenção.
 * `gestao` = quem gerencia o patrimônio (troca foto, gerencia chamados); os demais só consultam e reportam defeito.
 */
export const AssetDetailModal: React.FC<{ bem: any | null; gestao: boolean; onClose: () => void; onChanged?: () => void }> = ({ bem, gestao, onClose, onChanged }) => {
    const [aba, setAba] = useState<'historico' | 'manutencao'>('historico');
    const [eventos, setEventos] = useState<AssetEvent[] | null>(null);
    const [chamados, setChamados] = useState<Maintenance[]>([]);
    const [erro, setErro] = useState('');
    const [abrindo, setAbrindo] = useState(false);
    const [problema, setProblema] = useState('');
    const [tipo, setTipo] = useState('Corretiva');
    const [enviando, setEnviando] = useState(false);
    const [gerenciar, setGerenciar] = useState<Maintenance | null>(null);

    const carregar = useCallback(async () => {
        if (!bem) return;
        try {
            const [h, m] = await Promise.all([
                getAssetHistory(bem.id),
                gestao ? listMaintenanceOfAsset(bem.id) : listMyMaintenance().then((l) => l.filter((x) => String(x.patrimonyId?.id || x.patrimonyId) === bem.id)),
            ]);
            setEventos(h); setChamados(m); setErro('');
        } catch (e: any) { setErro(e.message || 'Não foi possível carregar.'); }
    }, [bem?.id, gestao]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { if (bem) { setAba('historico'); setEventos(null); setAbrindo(false); setProblema(''); carregar(); } }, [bem?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!bem) return null;
    const baixado = bem.status === 'Baixado';

    const abrir = async () => {
        if (!problema.trim()) { toast.error('Descreva o problema.'); return; }
        setEnviando(true);
        try {
            await openMaintenance({ patrimonyId: bem.id, problem: problema.trim(), kind: gestao ? tipo : 'Corretiva' });
            toast.success('Chamado aberto. O bem está marcado como em manutenção.');
            setAbrindo(false); setProblema(''); await carregar(); onChanged?.();
        } catch (e: any) { toast.error(e.message); } finally { setEnviando(false); }
    };

    return (
        <>
            <Modal isOpen={!!bem} onClose={onClose} size="lg" title={`#${bem.tagNumber} · ${bem.name}`}>
                <div className="space-y-5">
                    <div className="flex flex-col gap-4 sm:flex-row">
                        <AssetPhotoEditor id={bem.id} photoUrl={bem.photo?.url} editable={gestao && !baixado} onChange={onChanged ? () => onChanged() : undefined} />
                        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                            <div className="flex flex-wrap items-center gap-2"><CategoryBadge bem={bem} /><Badge variant={statusVariant(bem.status) as any}>{bem.status}</Badge></div>
                            <p className="text-gray-800"><b>{refName(bem.sector, '—')}</b> · {refName(bem.location, 'sem local')}</p>
                            {refName(bem.responsible, '') && <p className="text-xs text-gray-500">Responsável: {refName(bem.responsible)}</p>}
                            <p className="text-xs text-gray-500">{bem.lastCheckedAt ? `Última conferência física: ${dateBR(bem.lastCheckedAt)}` : 'Nunca conferido fisicamente'}</p>
                        </div>
                    </div>

                    <Segmented value={aba} onChange={setAba} options={[{ value: 'historico', label: 'Histórico' }, { value: 'manutencao', label: `Manutenção${chamados.filter(emAberto).length ? ` (${chamados.filter(emAberto).length})` : ''}` }]} />
                    {erro && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{erro}</p>}

                    {aba === 'historico' && (eventos === null && !erro ? <p className="text-sm text-gray-500">Carregando…</p> : eventos && eventos.length === 0 ? <p className="text-sm text-gray-500">Sem registros ainda.</p> : eventos && <AssetTimeline eventos={eventos} />)}

                    {aba === 'manutencao' && (
                        <div className="space-y-3" data-testid="aba-manutencao">
                            {!baixado && !abrindo && <Button variant="outline" onClick={() => setAbrindo(true)}>{gestao ? 'Abrir chamado de manutenção' : 'Reportar defeito'}</Button>}
                            {abrindo && (
                                <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                                    <Textarea label="O que está acontecendo? *" value={problema} onChange={(e) => setProblema(e.target.value)} rows={3} maxLength={1000} placeholder="Ex.: a tela não liga, ar não gela, cadeira quebrada…" />
                                    {gestao && <Select label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option>Corretiva</option><option>Preventiva</option></Select>}
                                    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setAbrindo(false)} disabled={enviando}>Cancelar</Button><Button onClick={abrir} loading={enviando}>Abrir chamado</Button></div>
                                </div>
                            )}
                            {chamados.length === 0 && !abrindo && <p className="text-sm text-gray-500">Nenhum chamado para este bem.</p>}
                            {chamados.map((m) => (
                                <div key={m.id} className="rounded-xl border border-gray-200 p-3">
                                    <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-gray-900 break-words">{m.problem}</p><Badge variant={MANUT_COR[m.status] as any}>{m.status}</Badge></div>
                                    <p className="text-xs text-gray-500">{dateBR(m.createdAt)} · {m.openedByName}{m.provider ? ` · ${m.provider}` : ''}{m.cost > 0 ? ` · ${m.cost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}</p>
                                    {gestao && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setGerenciar(m)}>{emAberto(m) ? 'Gerenciar' : 'Ver'}</Button>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </Modal>
            <MaintenanceEditModal chamado={gerenciar} onClose={() => setGerenciar(null)} onSaved={() => { carregar(); onChanged?.(); }} />
        </>
    );
};
