import React from 'react';
import { Input } from './ui/Input';
import { SUBUNIDADES, sugerirFracao, descreverFracao } from '../lib/fractionSuggest';
import { cn } from './ui/cn';

/**
 * Campos da retirada/compra fracionada, para QUALQUER tipo de produto: papel (folhas),
 * fio (metros), líquidos (mililitros), caixas (unidades)... A subunidade é livre; os botões
 * só aceleram. Mesmo componente no cadastro, na edição e no cadastro rápido da nota.
 */
export const FractionFields: React.FC<{
    unit: string; price: number; quantity?: number;
    fractionUnit: string; unitsPerPack: number; looseQuantity?: number;
    onFractionUnit: (v: string) => void; onUnitsPerPack: (v: number) => void; onLooseQuantity?: (v: number) => void;
    disabled?: boolean;
}> = ({ unit, price, quantity, fractionUnit, unitsPerPack, looseQuantity = 0, onFractionUnit, onUnitsPerPack, onLooseQuantity, disabled }) => {
    const sugestao = sugerirFracao(unit);
    const sugestaoJaUsada = !!sugestao && sugestao.fractionUnit === fractionUnit && sugestao.unitsPerPack === unitsPerPack;
    const porUnidade = Math.max(1, unitsPerPack || 1);
    const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });

    return (
        <div className="space-y-4">
            {sugestao && !sugestaoJaUsada && (
                <button type="button" disabled={disabled}
                    onClick={() => { onFractionUnit(sugestao.fractionUnit); onUnitsPerPack(sugestao.unitsPerPack); }}
                    className="w-full rounded-lg border border-dashed border-primary-300 bg-primary-50 px-3 py-2 text-left text-xs text-primary-900 hover:bg-primary-100">
                    💡 Sugestão para <b>{unit}</b>: <b>{descreverFracao(unit, sugestao.fractionUnit, sugestao.unitsPerPack)}</b> — toque para usar
                </button>
            )}

            <div>
                <p className="field-label">Cada 1 {unit || 'unidade'} é dividido em…</p>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-white/70 px-2.5 py-2 text-sm font-bold text-gray-700 ring-1 ring-gray-200">1 {unit || 'unidade'} =</span>
                    <input type="number" min={2} inputMode="numeric" aria-label="Quantidade por unidade"
                        className="field !w-28 text-center font-bold" value={unitsPerPack || ''} disabled={disabled}
                        onChange={(e) => onUnitsPerPack(parseInt(e.target.value, 10) || 0)} />
                    <input className="field !w-44 font-semibold" aria-label="Nome da subunidade" value={fractionUnit} disabled={disabled}
                        onChange={(e) => onFractionUnit(e.target.value)} placeholder="Nome da subunidade" maxLength={40} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Subunidades comuns">
                    {SUBUNIDADES.map((s) => (
                        <button key={s} type="button" disabled={disabled} onClick={() => onFractionUnit(s)}
                            className={cn('rounded-full border px-2.5 py-1 text-xs font-semibold transition',
                                s.toLowerCase() === fractionUnit.trim().toLowerCase()
                                    ? 'border-primary-500 bg-primary-100 text-primary-800'
                                    : 'border-gray-200 bg-white text-gray-600 hover:border-primary-300 hover:text-primary-700')}>
                            {s}
                        </button>
                    ))}
                </div>
                <p className="mt-1.5 text-[11px] text-gray-500">Qualquer nome vale — papel em folhas, fio em metros, líquido em mililitros, caixa em unidades…</p>
            </div>

            {onLooseQuantity && (
                <Input label={`Saldo avulso (já aberto), em ${fractionUnit || 'subunidade'}`} type="number" min="0" value={looseQuantity}
                    onChange={(e) => onLooseQuantity(parseInt(e.target.value, 10) || 0)} disabled={disabled}
                    hint="Quanto já está solto, fora de embalagem fechada. Deixe 0 se tudo está fechado." />
            )}

            <p className="rounded-lg border border-gray-200 bg-white/70 px-3 py-2 text-xs text-gray-600">
                {quantity != null && <>Estoque total: <b>{quantity} {unit}</b>{looseQuantity ? <> + <b>{looseQuantity} {fractionUnit}</b></> : null} = <b>{(quantity * porUnidade + (looseQuantity || 0)).toLocaleString('pt-BR')} {fractionUnit || 'subunidades'}</b>. </>}
                Custo por {fractionUnit || 'subunidade'}: <b>{fmt((price || 0) / porUnidade)}</b>.
            </p>
        </div>
    );
};
