import React, { useEffect, useState } from 'react';
import { listLots, Lot } from '../lib/api';
import { dateBR } from '../lib/format';

/** Na hora de separar o material: lembra quais lotes vencem primeiro (só quando algum está perto). */
export const ValidityHint: React.FC<{ productIds: string[] }> = ({ productIds }) => {
    const [lotes, setLotes] = useState<Lot[]>([]);
    useEffect(() => { listLots().then((l) => setLotes(Array.isArray(l) ? l : [])).catch(() => undefined); }, []);
    const vistos = new Set<string>();
    // a lista já vem do que vence primeiro: fica o primeiro lote com saldo de cada produto do pedido
    const avisos = lotes.filter((l) => l.remaining > 0 && l.state !== 'ok' && productIds.includes(l.productId) && !vistos.has(l.productId) && !!vistos.add(l.productId));
    if (!avisos.length) return null;
    return (
        <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {avisos.map((l) => (
                <li key={l.id}><b>{l.productName}:</b> {l.state === 'vencido' ? 'há lote VENCIDO desde' : 'separe primeiro o que vence em'} {dateBR(l.expiryDate, { timeZone: 'UTC' })} ({l.remaining} {l.unit})</li>
            ))}
        </ul>
    );
};
