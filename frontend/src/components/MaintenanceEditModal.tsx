import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input, Textarea } from './ui/Input';
import { Select } from './ui/Select';
import { Maintenance, updateMaintenance } from '../lib/api';
import { dateTimeBR } from '../lib/format';

export const MANUT_COR: Record<string, string> = { 'Aberto': 'warning', 'Em andamento': 'info', 'Aguardando peça': 'warning', 'Concluído': 'success', 'Cancelado': 'secondary' };
export const emAberto = (m: Pick<Maintenance, 'status'>) => ['Aberto', 'Em andamento', 'Aguardando peça'].includes(m.status);

/** Gestão do chamado: andamento, prestador, prazo, custo e conclusão. */
export const MaintenanceEditModal: React.FC<{ chamado: Maintenance | null; onClose: () => void; onSaved: (m: Maintenance) => void }> = ({ chamado, onClose, onSaved }) => {
    const [status, setStatus] = useState('');
    const [provider, setProvider] = useState('');
    const [prazo, setPrazo] = useState('');
    const [cost, setCost] = useState('');
    const [resolution, setResolution] = useState('');
    const [nota, setNota] = useState('');
    const [saving, setSaving] = useState(false);
    const [erro, setErro] = useState('');

    useEffect(() => {
        if (!chamado) return;
        setStatus(chamado.status); setProvider(chamado.provider || ''); setPrazo(chamado.expectedDate ? String(chamado.expectedDate).slice(0, 10) : '');
        setCost(chamado.cost ? String(chamado.cost).replace('.', ',') : ''); setResolution(chamado.resolution || ''); setNota(''); setErro('');
    }, [chamado?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!chamado) return null;
    const aberto = emAberto(chamado);
    const fechando = status === 'Concluído' || status === 'Cancelado';

    const salvar = async () => {
        setSaving(true); setErro('');
        try {
            const valor = cost.trim() === '' ? 0 : Number(cost.replace(/\./g, '').replace(',', '.'));
            if (Number.isNaN(valor) || valor < 0) { setErro('Custo inválido.'); setSaving(false); return; }
            const r = await updateMaintenance(chamado.id, { status, provider, expectedDate: prazo, cost: valor, resolution, text: nota });
            toast.success(status === 'Concluído' ? 'Manutenção concluída.' : 'Chamado atualizado.');
            onSaved(r); onClose();
        } catch (e: any) { setErro(e.message || 'Não foi possível salvar.'); } finally { setSaving(false); }
    };

    return (
        <Modal isOpen={!!chamado} onClose={onClose} size="md" title={`Manutenção · #${chamado.tagNumber}`} subtitle={chamado.bemName}
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Fechar</Button>{aberto && <Button onClick={salvar} loading={saving}>Salvar</Button>}</div>}>
            <div className="space-y-4">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
                    <p className="font-semibold text-gray-900 break-words">{chamado.problem}</p>
                    <p className="text-xs text-gray-500">{chamado.kind} · aberto por {chamado.openedByName || '—'} em {dateTimeBR(chamado.createdAt)}</p>
                </div>
                {aberto ? (
                    <>
                        <Select label="Situação" value={status} onChange={(e) => setStatus(e.target.value)}>
                            {['Aberto', 'Em andamento', 'Aguardando peça', 'Concluído', 'Cancelado'].map((s) => <option key={s} value={s}>{s}</option>)}
                        </Select>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Input label="Prestador / assistência" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Ex.: Assistência Alfa" />
                            <Input label="Previsão de retorno" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
                        </div>
                        <Input label="Custo (R$)" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0,00" hint="Pode ser preenchido no fim, com o valor final." />
                        {fechando && status === 'Concluído' && <Textarea label="O que foi feito *" value={resolution} onChange={(e) => setResolution(e.target.value)} rows={2} placeholder="Ex.: troca da tela, limpeza e teste" />}
                        {!fechando && <Textarea label="Anotação de andamento (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} rows={2} placeholder="Ex.: peça pedida, chega dia 10" />}
                        {erro && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">{erro}</p>}
                    </>
                ) : (
                    <div className="space-y-1 text-sm text-gray-700">
                        <p><b>{chamado.status}</b>{chamado.closedAt ? ` em ${dateTimeBR(chamado.closedAt)}` : ''}</p>
                        {chamado.provider && <p>Prestador: {chamado.provider}</p>}
                        {chamado.cost > 0 && <p>Custo: {chamado.cost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>}
                        {chamado.resolution && <p>Resolução: {chamado.resolution}</p>}
                    </div>
                )}
                <div>
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Andamento</p>
                    <ul className="space-y-1.5 text-xs text-gray-600">
                        {[...chamado.updates].reverse().map((u, i) => <li key={i}><b>{u.status}</b> · {u.text || '—'} <span className="text-gray-400">({u.byName}, {dateTimeBR(u.at)})</span></li>)}
                    </ul>
                </div>
            </div>
        </Modal>
    );
};
