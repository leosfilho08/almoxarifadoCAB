import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { Order, UnitType } from '../../types';
import { useData } from '../../context/DataContext';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { cn } from '../ui/cn';
import { IconCheck, IconAlert } from '../ui/Icons';
import { returnBalance, describeUnits, toUnits, isFractionable } from '../../lib/returns';
import { perPack } from '../../lib/units';
import { dateTimeBR, plural } from '../../lib/format';
import { orderNo } from '../../lib/orders';

interface Draft { qty: number; unitType: UnitType; }

/**
 * Devolução de itens (ou parte deles) de um pedido autorizado.
 * Ex.: retirou 1 caixa com 48 copos, usou 20 → devolve 28 copos ao estoque.
 */
export const ReturnModal: React.FC<{ order: Order | null; onClose: () => void; onDone?: (order: Order) => void }> = ({ order, onClose, onDone }) => {
    const { addOrderReturn } = useData();
    const lines = useMemo(() => (order ? returnBalance(order) : []), [order]);
    const [draft, setDraft] = useState<Record<string, Draft>>({});
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const init: Record<string, Draft> = {};
        lines.forEach((l) => { init[l.product.id] = { qty: 0, unitType: isFractionable(l.product) ? 'fraction' : 'pack' }; });
        setDraft(init);
        setReason('');
    }, [lines]);

    if (!order) return null;

    const errors: Record<string, string> = {};
    const chosen = lines.map((l) => {
        const d = draft[l.product.id] || { qty: 0, unitType: 'pack' as UnitType };
        const units = toUnits(d.qty || 0, d.unitType, l.product);
        if (d.qty > 0 && units > l.remaining) errors[l.product.id] = `Máximo: ${describeUnits(l.remaining, l.product)}`;
        return { l, d, units };
    }).filter((c) => c.d.qty > 0);
    const hasErrors = Object.keys(errors).length > 0;

    const setLine = (id: string, patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    const returnAll = (id: string) => {
        const l = lines.find((x) => x.product.id === id)!;
        const size = perPack(l.product);
        // devolve tudo que resta: em embalagens inteiras quando possível, senão em frações
        if (size > 1 && l.remaining % size !== 0 && isFractionable(l.product)) setLine(id, { qty: l.remaining, unitType: 'fraction' });
        else setLine(id, { qty: l.remaining / size, unitType: 'pack' });
    };

    const submit = async () => {
        if (!chosen.length || hasErrors) return;
        setSaving(true);
        try {
            await addOrderReturn(order.id, chosen.map((c) => ({ productId: c.l.product.id, quantity: c.d.qty, unitType: c.d.unitType })), reason.trim());
            toast.success('Devolução registrada. As quantidades voltaram ao estoque.');
            onDone?.(order);
            onClose();
        } catch { /* toast exibido pela camada de dados */ } finally { setSaving(false); }
    };

    return (
        <Modal isOpen onClose={onClose} size="lg" title={`Devolução — pedido ${orderNo(order)}`}
            subtitle={`${order.sectorId?.name || ''} · retirado em ${dateTimeBR(order.authorizedAt || order.createdAt)}`}
            footer={
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-500">{chosen.length ? `${plural(chosen.length, 'item será devolvido', 'itens serão devolvidos')} ao estoque` : 'Informe a quantidade a devolver'}</span>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
                        <Button variant="success" icon={<IconCheck className="h-4 w-4" />} loading={saving} disabled={!chosen.length || hasErrors} onClick={submit}>Confirmar devolução</Button>
                    </div>
                </div>
            }>
            <div className="space-y-4">
                <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800">
                    Informe apenas o que <b>voltou fisicamente</b> ao almoxarifado. Itens inteiros voltam como embalagens fechadas; partes voltam como unidades avulsas.
                </p>
                <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="table-base">
                        <thead><tr><th>Produto</th><th className="!text-right">Retirado</th><th className="!text-right">Já devolvido</th><th className="!text-right">Pode devolver</th><th className="w-64">Devolver agora</th></tr></thead>
                        <tbody>
                            {lines.map((l) => {
                                const d = draft[l.product.id] || { qty: 0, unitType: 'pack' as UnitType };
                                const frac = isFractionable(l.product);
                                const done = l.remaining === 0;
                                return (
                                    <tr key={l.product.id} className={cn(done && 'opacity-60')}>
                                        <td><p className="font-medium text-gray-900">{l.product.name}</p>
                                            {frac ? <p className="text-xs text-primary-700">1 {l.product.unit} = {perPack(l.product)} {l.product.fractionUnit}</p>
                                                : perPack(l.product) <= 1 && <p className="text-xs text-gray-500">Devolução só em {l.product.unit} inteiras</p>}
                                        </td>
                                        <td className="text-right whitespace-nowrap">{describeUnits(l.delivered, l.product)}</td>
                                        <td className="text-right whitespace-nowrap text-emerald-700">{l.returned ? describeUnits(l.returned, l.product) : '—'}</td>
                                        <td className="text-right whitespace-nowrap font-bold">{describeUnits(l.remaining, l.product)}</td>
                                        <td>
                                            {done ? <span className="text-xs font-semibold text-emerald-700">Tudo devolvido</span> : (
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <input type="number" min={0} value={d.qty || ''} placeholder="0" aria-label={`Quantidade a devolver de ${l.product.name}`}
                                                            onChange={(e) => setLine(l.product.id, { qty: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                                                            className={cn('field !w-20 text-center', errors[l.product.id] && '!border-rose-400')} />
                                                        {frac ? (
                                                            <select className="field !w-auto !py-2" value={d.unitType} onChange={(e) => setLine(l.product.id, { unitType: e.target.value as UnitType })} aria-label="Unidade">
                                                                <option value="fraction">{l.product.fractionUnit}</option>
                                                                <option value="pack">{l.product.unit}</option>
                                                            </select>
                                                        ) : <span className="text-sm text-gray-600">{l.product.unit}</span>}
                                                        <button onClick={() => returnAll(l.product.id)} className="text-xs font-semibold text-primary-700 hover:underline whitespace-nowrap">Tudo</button>
                                                    </div>
                                                    {errors[l.product.id] && <p className="flex items-center gap-1 text-xs font-semibold text-rose-600"><IconAlert className="h-3.5 w-3.5" />{errors[l.product.id]}</p>}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {lines.some((l) => !isFractionable(l.product) && perPack(l.product) <= 1) && (
                    <p className="text-xs text-gray-500">Para devolver parte de uma embalagem (ex.: 28 copos de uma caixa com 48), ative <b>“Permitir retirada fracionada”</b> no cadastro do produto.</p>
                )}
                <Textarea label="Motivo / observação" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: sobrou do evento, não há onde armazenar no setor" maxLength={500} />
            </div>
        </Modal>
    );
};
