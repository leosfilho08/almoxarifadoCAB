import React, { useEffect, useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { SearchSelect } from './ui/SearchSelect';
import { CategoryBadge } from './PatrimonyCategory';
import { refId, refName } from '../lib/format';

interface Opt { id: string; name: string }

/**
 * Movimentar um bem: escolher o setor e (opcional) a sala de destino.
 * Usado na gestão de patrimônio e em "Meus bens". `direto` = quem gerencia: a mudança vale na hora;
 * os demais enviam um pedido que a gestão autoriza.
 */
export const MoveAssetModal: React.FC<{
    patrimony: any; sectors: Opt[]; locations: Opt[]; direto: boolean; isOpen: boolean; onClose: () => void;
    onSubmit: (d: { destinationSector: string; destinationLocation?: string; reason: string }) => Promise<void>;
}> = ({ patrimony, sectors, locations, direto, isOpen, onClose, onSubmit }) => {
    const [setor, setSetor] = useState('');
    const [local, setLocal] = useState('');
    const [motivo, setMotivo] = useState('');
    const [saving, setSaving] = useState(false);
    const [erro, setErro] = useState('');

    useEffect(() => { if (isOpen) { setSetor(refId(patrimony?.sector) || ''); setLocal(''); setMotivo(''); setErro(''); } }, [isOpen, patrimony?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const setorAtual = refId(patrimony?.sector);
    const localAtual = refId(patrimony?.location);
    const mudou = (setor && setor !== setorAtual) || (local && local !== localAtual);

    const enviar = async () => {
        if (!mudou) { setErro('Escolha um setor ou local diferente do atual.'); return; }
        setSaving(true); setErro('');
        try { await onSubmit({ destinationSector: setor, destinationLocation: local || undefined, reason: motivo.trim() }); onClose(); }
        catch (e: any) { setErro(e.message || 'Não foi possível enviar.'); }
        finally { setSaving(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="md" title={direto ? 'Movimentar bem' : 'Pedir movimentação'}
            footer={<div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
                <Button onClick={enviar} loading={saving} disabled={!mudou}>{direto ? 'Movimentar agora' : 'Enviar pedido'}</Button>
            </div>}>
            <div className="space-y-4">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-black text-gray-900">#{patrimony?.tagNumber}</span>
                        <CategoryBadge bem={patrimony} />
                    </div>
                    <p className="mt-1 font-semibold text-gray-900">{patrimony?.name}</p>
                    <p className="text-xs text-gray-500">Agora em: <b>{refName(patrimony?.sector, '—')}</b> · {refName(patrimony?.location, 'sem local')}</p>
                </div>
                <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Novo setor</label>
                    <SearchSelect value={setor} onChange={(v) => setSetor(v || '')} options={sectors.map((s) => ({ value: s.id, label: s.name }))} placeholder="Escolha o setor" searchPlaceholder="Buscar setor..." />
                </div>
                <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Nova sala / local <span className="font-normal normal-case">(opcional)</span></label>
                    <SearchSelect value={local} onChange={(v) => setLocal(v || '')} options={locations.map((l) => ({ value: l.id, label: l.name }))} clearLabel="Manter o local atual" placeholder="Manter o local atual" searchPlaceholder="Buscar local..." />
                </div>
                <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Motivo <span className="font-normal normal-case">(opcional)</span></label>
                    <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={500} className="field min-h-[72px] w-full" placeholder="Ex.: troca de sala, empréstimo para o evento..." />
                </div>
                {!direto && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">O pedido vai para a gestão do patrimônio. O bem só muda de lugar quando for autorizado.</p>}
                {erro && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">{erro}</p>}
            </div>
        </Modal>
    );
};
