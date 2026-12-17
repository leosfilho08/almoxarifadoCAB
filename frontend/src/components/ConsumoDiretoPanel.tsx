/**
 * "Uso e consumo": painel único usado no lançamento manual e na revisão de XML, cupom e Notas da Receita.
 * Mostra "marcar todos" e, havendo itens de consumo, pede o setor (obrigatório), responsável, motivo e data.
 */
import React from 'react';
import { ConsumoDireto, Sector } from '../types';

export const DestinoSelect: React.FC<{ value?: 'estoque' | 'consumo'; onChange: (v: 'estoque' | 'consumo') => void; compact?: boolean }> = ({ value = 'estoque', onChange, compact }) => (
    <div role="group" aria-label="Destino do item" className={`inline-flex overflow-hidden rounded-lg border border-gray-300 bg-white text-[11px] font-bold ${compact ? '' : 'mt-1'}`}>
        {(['estoque', 'consumo'] as const).map((d) => (
            <button key={d} type="button" aria-pressed={value === d} onClick={() => onChange(d)}
                className={`px-2.5 py-1 transition-colors ${value === d ? (d === 'consumo' ? 'bg-amber-500 text-white' : 'bg-primary-600 text-white') : 'text-gray-500 hover:bg-gray-100'}`}>
                {d === 'estoque' ? 'Estoque' : 'Uso e consumo'}
            </button>
        ))}
    </div>
);

export const ConsumoDiretoPanel: React.FC<{
    total: number; quantos: number;
    consumo: ConsumoDireto; onChange: (c: ConsumoDireto) => void;
    onMarcarTodos: (destino: 'estoque' | 'consumo') => void;
    sectors: Sector[]; dataEntrada?: string;
}> = ({ total, quantos, consumo, onChange, onMarcarTodos, sectors, dataEntrada }) => {
    if (total === 0) return null;
    return (
        <div className={`rounded-xl border p-4 ${quantos ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white'}`} data-testid="painel-consumo">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h4 className="text-sm font-extrabold text-gray-800">Uso e consumo</h4>
                    <p className="text-xs text-gray-500">Itens já usados: entram na nota e saem na hora, só para controle. O saldo do estoque não muda.</p>
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={() => onMarcarTodos('consumo')} disabled={quantos === total}
                        className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40">Marcar todos como uso e consumo</button>
                    {quantos > 0 && (
                        <button type="button" onClick={() => onMarcarTodos('estoque')}
                            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-100">Voltar todos ao estoque</button>
                    )}
                </div>
            </div>
            {quantos > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <p className="text-xs font-semibold text-amber-900 sm:col-span-2">{quantos} de {total} {total === 1 ? 'item' : 'itens'} em uso e consumo.</p>
                    <label className="text-xs font-bold text-gray-600">Setor que consumiu *
                        <select className="field mt-1 w-full" value={consumo.sectorId} onChange={(e) => onChange({ ...consumo, sectorId: e.target.value })} aria-label="Setor que consumiu">
                            <option value="">Selecione o setor...</option>
                            {sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-bold text-gray-600">Data do consumo
                        <input type="date" className="field mt-1 w-full" value={consumo.data || dataEntrada || ''} min={dataEntrada} onChange={(e) => onChange({ ...consumo, data: e.target.value })} aria-label="Data do consumo" />
                    </label>
                    <label className="text-xs font-bold text-gray-600">Responsável (opcional)
                        <input className="field mt-1 w-full" maxLength={120} value={consumo.responsavel || ''} onChange={(e) => onChange({ ...consumo, responsavel: e.target.value })} placeholder="Quem usou" aria-label="Responsável" />
                    </label>
                    <label className="text-xs font-bold text-gray-600">Motivo (opcional)
                        <input className="field mt-1 w-full" maxLength={300} value={consumo.motivo || ''} onChange={(e) => onChange({ ...consumo, motivo: e.target.value })} placeholder="Ex.: material da prova final" aria-label="Motivo" />
                    </label>
                </div>
            )}
        </div>
    );
};
