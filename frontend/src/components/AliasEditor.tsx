import React, { useEffect, useRef, useState } from 'react';
import { getAliasSuggestions, AliasSuggestion } from '../lib/api';
import { cn } from './ui/cn';

const MAX = 12;
const rotulo: Record<AliasSuggestion['origem'], string> = { 'dicionário': 'do dicionário', aprendido: 'já usado antes', 'produto parecido': 'de produto parecido' };

/**
 * Campo de apelidos: o administrador digita (Enter ou vírgula) ou aceita as sugestões do sistema.
 * O que for salvo aqui entra nas buscas e fica guardado para as próximas entradas de itens parecidos.
 */
export const AliasEditor: React.FC<{
    name: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean;
    /** Sugestões já calculadas (ex.: vindas da leitura do XML); se faltar, busca pelo nome digitado */
    sugestoes?: AliasSuggestion[]; label?: string; compact?: boolean;
}> = ({ name, value, onChange, disabled, sugestoes, label = 'Apelidos (como o pessoal chama)', compact }) => {
    const [texto, setTexto] = useState('');
    const [buscadas, setBuscadas] = useState<AliasSuggestion[]>([]);
    const ultimo = useRef('');

    // sem sugestões prontas: pergunta ao servidor depois que a pessoa para de digitar o nome
    useEffect(() => {
        if (sugestoes) return;
        const n = name.trim();
        if (n.length < 3) { setBuscadas([]); return; }
        const t = window.setTimeout(() => {
            ultimo.current = n;
            getAliasSuggestions([n], value).then((r) => { if (ultimo.current === n) setBuscadas(r[0]?.suggestions || []); }).catch(() => setBuscadas([]));
        }, 500);
        return () => window.clearTimeout(t);
    }, [name, sugestoes, value.join('|')]);   // eslint-disable-line react-hooks/exhaustive-deps

    const chave = (s: string) => s.trim().toLowerCase();
    const jaTem = (s: string) => value.some((v) => chave(v) === chave(s));
    const adicionar = (s: string) => {
        const limpo = s.replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!limpo || jaTem(limpo) || value.length >= MAX) return;
        onChange([...value, limpo]);
    };
    const confirmarTexto = () => { texto.split(',').forEach(adicionar); setTexto(''); };
    const lista = (sugestoes || buscadas).filter((s) => !jaTem(s.alias));

    return (
        <div className="space-y-2" data-testid="alias-editor">
            <label className="block text-sm font-semibold text-gray-700">{label} <span className="font-normal text-gray-400">(opcional)</span></label>
            <div className={cn('flex flex-wrap items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-2 py-1.5 focus-within:border-primary-500', disabled && 'opacity-60')}>
                {value.map((a) => (
                    <span key={a} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800">
                        {a}
                        <button type="button" disabled={disabled} onClick={() => onChange(value.filter((v) => v !== a))} className="text-primary-600 hover:text-red-600" aria-label={`Remover apelido ${a}`}>✕</button>
                    </span>
                ))}
                <input value={texto} disabled={disabled || value.length >= MAX} onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); confirmarTexto(); } else if (e.key === 'Backspace' && !texto && value.length) onChange(value.slice(0, -1)); }}
                    onBlur={confirmarTexto} data-testid="alias-input"
                    placeholder={value.length ? '' : 'Ex.: pano de chão — Enter para adicionar'}
                    className="min-w-[10rem] flex-1 bg-transparent px-1 py-1 text-sm text-gray-900 outline-none placeholder:text-gray-400" />
            </div>
            {lista.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="alias-sugestoes">
                    <span className="text-xs text-gray-500">Sugestões:</span>
                    {lista.map((s) => (
                        <button key={s.alias} type="button" disabled={disabled || value.length >= MAX} onClick={() => adicionar(s.alias)} title={rotulo[s.origem]}
                            className="rounded-full border border-dashed border-primary-400 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-50">+ {s.alias}</button>
                    ))}
                    {!compact && lista.length > 1 && (
                        <button type="button" disabled={disabled} onClick={() => lista.forEach((s) => adicionar(s.alias))} className="text-xs font-semibold text-gray-600 underline">adicionar todas</button>
                    )}
                </div>
            )}
            {!compact && <p className="text-xs text-gray-500">O apelido entra na busca de todas as telas e fica guardado: na próxima entrada de um item parecido, o sistema já sugere.</p>}
        </div>
    );
};
