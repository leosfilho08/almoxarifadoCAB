/**
 * "Compra rápida": para quem foi a baixa. Setor obrigatório; pessoa, motivo e data opcionais.
 * A pessoa pode ser escolhida entre os usuários do sistema ou digitada (quem não tem login também recebe material).
 */
import React from 'react';
import { ConsumoDireto, Sector } from '../types';

export const CompraRapidaPanel: React.FC<{
    consumo: ConsumoDireto; onChange: (c: ConsumoDireto) => void;
    sectors: Sector[]; pessoas: string[]; dataCompra?: string; disabled?: boolean;
}> = ({ consumo, onChange, sectors, pessoas, dataCompra, disabled }) => (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4" data-testid="painel-compra-rapida">
        <h4 className="text-sm font-extrabold text-gray-800">⚡ Para quem foi?</h4>
        <p className="mb-3 text-xs text-gray-600">A compra já sai na hora para o setor: o saldo do estoque não muda, e o gasto entra no setor e nos relatórios.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-gray-600 sm:col-span-2">Setor *
                <select className="field mt-1 w-full" value={consumo.sectorId} disabled={disabled} required onChange={(e) => onChange({ ...consumo, sectorId: e.target.value })} aria-label="Setor que recebeu" data-testid="cr-setor">
                    <option value="">Selecione o setor...</option>
                    {sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </label>
            <label className="text-xs font-bold text-gray-600">Pessoa (opcional)
                <input className="field mt-1 w-full" list="cr-pessoas" maxLength={120} disabled={disabled} value={consumo.responsavel || ''} onChange={(e) => onChange({ ...consumo, responsavel: e.target.value })} placeholder="Quem recebeu" aria-label="Pessoa que recebeu" data-testid="cr-pessoa" />
                <datalist id="cr-pessoas">{pessoas.map((n) => <option key={n} value={n} />)}</datalist>
            </label>
            <label className="text-xs font-bold text-gray-600">Data da baixa
                <input type="date" className="field mt-1 w-full" disabled={disabled} value={consumo.data || dataCompra || ''} min={dataCompra} onChange={(e) => onChange({ ...consumo, data: e.target.value })} aria-label="Data da baixa" />
            </label>
            <label className="text-xs font-bold text-gray-600 sm:col-span-2">Motivo (opcional)
                <input className="field mt-1 w-full" maxLength={300} disabled={disabled} value={consumo.motivo || ''} onChange={(e) => onChange({ ...consumo, motivo: e.target.value })} placeholder="Ex.: material da feira de ciências" aria-label="Motivo" />
            </label>
        </div>
    </div>
);
